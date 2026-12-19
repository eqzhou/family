"""Reusable Bedtime Nest API router mountable standalone or inside the main family hub."""

from __future__ import annotations

from collections.abc import Callable
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from qinzi_hub.domain.auth import Principal
from qinzi_hub.gateway.llm_gateway import LLMGateway
from qinzi_hub.repository.bedtime_memory_store import BedtimeMemoryStore
from qinzi_hub.repository.media_store import MediaStore
from qinzi_hub.repository.sqlite_repo import LearnerRepository
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.repository.storybook_store import StorybookRepository

from story_nest.domain import (
    BEDTIME_SERIES,
    BEDTIME_SERIES_BY_ID,
    BEDTIME_SOOTHE_BY_ID,
    BEDTIME_SOOTHE_THEMES,
    BedtimePlaylistResponse,
    CreateBedtimeTaleReq,
    UpdateBedtimePreferencesReq,
)
from story_nest.generator import build_bedtime_playlist, generate_bedtime_tale


def _unlink_drawing_url(drawings_dir: Path | None, url: str | None, user_id: str) -> None:
    if drawings_dir is None or not url or not url.startswith("/api/drawings/"):
        return
    filename = url.removeprefix("/api/drawings/").split("?", 1)[0].strip()
    if "/" in filename or "\\" in filename or ".." in filename or "\x00" in filename:
        return
    safe_uid = "".join(ch for ch in user_id if ch.isalnum() or ch in "-_")
    if not safe_uid:
        return
    base = drawings_dir.resolve()
    user_dir = (base / safe_uid).resolve()
    if user_dir.parent != base:
        return
    candidate = (user_dir / filename).resolve()
    if candidate.parent == user_dir and candidate.is_file():
        candidate.unlink(missing_ok=True)


def build_bedtime_router(
    *,
    repo: LearnerRepository,
    book_store: StorybookRepository,
    gateway_for_user: Callable[[str], LLMGateway],
    require_principal_dep: Callable[..., Principal],
    verify_csrf_dep: Callable[..., None],
    stars_store: StarsRepository | None = None,
    memory_store: BedtimeMemoryStore | None = None,
    media_store: MediaStore | None = None,
    drawings_dir: Path | None = None,
) -> APIRouter:
    """Create tenant-isolated /api/bedtime/* router backed purely by qinzi-hub ports."""
    router = APIRouter(
        prefix="/api/bedtime",
        dependencies=[Depends(require_principal_dep), Depends(verify_csrf_dep)],
    )

    @router.get("/series")
    def list_bedtime_series(
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> dict[str, object]:
        _ = principal
        return {
            "series": list(BEDTIME_SERIES),
            "soothe_themes": list(BEDTIME_SOOTHE_THEMES),
        }

    @router.get("/{child_id}/playlist")
    def get_bedtime_playlist(
        child_id: str,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> BedtimePlaylistResponse:
        try:
            child = repo.get_child(principal.user_id, child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        books = book_store.list_books(principal.user_id, child_id)
        prefs = (
            memory_store.get_preferences(principal.user_id, child_id)
            if memory_store is not None
            else None
        )
        return build_bedtime_playlist(child=child, books=books, preferences=prefs)

    @router.post("/{child_id}/tales", status_code=201)
    def create_bedtime_tale(
        child_id: str,
        req: CreateBedtimeTaleReq,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> dict[str, object]:
        if req.series_id not in BEDTIME_SERIES_BY_ID and req.series_id not in BEDTIME_SOOTHE_BY_ID:
            raise HTTPException(status_code=422, detail="未知的晚安故事系列或主题")
        try:
            child = repo.get_child(principal.user_id, child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

        gateway = gateway_for_user(principal.user_id)
        if req.generate_cover:
            preflight = getattr(gateway, "preflight_image", None)
            if callable(preflight):
                preflight()

        book = generate_bedtime_tale(
            user_id=principal.user_id,
            child=child,
            book_store=book_store,
            gateway=gateway,
            series_id=req.series_id,
            child_day_memory=req.child_day_memory,
            mood=req.mood,
            language_mode=req.language_mode,
            soothe_theme=req.soothe_theme,
            freeform_idea=req.freeform_idea,
            generate_cover=req.generate_cover,
            memory_store=memory_store,
            drawings_dir=drawings_dir,
        )
        if stars_store is not None:
            stars_store.award_stars(
                principal.user_id,
                child.id,
                delta=2,
                source="bedtime_create",
                source_key=f"bedtime:create:{book.id}",
                reason_zh=f"创作晚安故事《{book.title_zh}》",
            )
        return {"book": book}

    @router.put("/{child_id}/preferences")
    def update_bedtime_preferences(
        child_id: str,
        req: UpdateBedtimePreferencesReq,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> dict[str, object]:
        if memory_store is None:
            raise HTTPException(status_code=503, detail="晚安偏好服务暂不可用")
        try:
            repo.get_child(principal.user_id, child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

        next_media_id = req.parent_voice_media_id
        if next_media_id is not None and next_media_id.strip():
            if media_store is None:
                raise HTTPException(status_code=503, detail="私有媒体服务暂不可用")
            next_media_id = next_media_id.strip()

        try:
            updated, old_media_id = memory_store.update_parent_voice_with_previous(
                principal.user_id,
                child_id,
                parent_voice_media_id=next_media_id,
                play_parent_voice_mode=req.play_parent_voice_mode,
                verify_audio_media=bool(next_media_id),
            )
        except FileNotFoundError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        if (
            media_store is not None
            and next_media_id is not None
            and old_media_id
            and old_media_id != next_media_id
        ):
            media_store.delete_media_if_unreferenced(principal.user_id, (old_media_id,))
        return {"preferences": updated}

    @router.delete("/{child_id}/tales/{book_id}")
    def delete_bedtime_tale(
        child_id: str,
        book_id: str,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> dict[str, bool]:
        try:
            repo.get_child(principal.user_id, child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        existing = book_store.delete_book(principal.user_id, child_id, book_id)
        if existing is None:
            raise HTTPException(status_code=404, detail="未找到该晚安故事")
        for pg in existing.pages:
            _unlink_drawing_url(drawings_dir, pg.image_url, principal.user_id)
        return {"deleted": True}

    return router

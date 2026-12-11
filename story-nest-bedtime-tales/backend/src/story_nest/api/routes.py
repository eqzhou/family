"""Reusable Bedtime Nest API router mountable standalone or inside the main family hub."""

from __future__ import annotations

from collections.abc import Callable

from fastapi import APIRouter, Depends, HTTPException
from qinzi_hub.domain.auth import Principal
from qinzi_hub.gateway.llm_gateway import LLMGateway
from qinzi_hub.repository.sqlite_repo import LearnerRepository
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.repository.storybook_store import StorybookRepository

from story_nest.domain import (
    BEDTIME_SERIES,
    BEDTIME_SERIES_BY_ID,
    BedtimePlaylistResponse,
    BedtimeSeries,
    CreateBedtimeTaleReq,
)
from story_nest.generator import build_bedtime_playlist, generate_bedtime_tale


def build_bedtime_router(
    *,
    repo: LearnerRepository,
    book_store: StorybookRepository,
    gateway_for_user: Callable[[str], LLMGateway],
    require_principal_dep: Callable[..., Principal],
    verify_csrf_dep: Callable[..., None],
    stars_store: StarsRepository | None = None,
) -> APIRouter:
    """Create tenant-isolated /api/bedtime/* router backed purely by qinzi-hub ports."""
    router = APIRouter(
        prefix="/api/bedtime",
        dependencies=[Depends(require_principal_dep), Depends(verify_csrf_dep)],
    )

    @router.get("/series")
    def list_bedtime_series(
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> dict[str, list[BedtimeSeries]]:
        _ = principal
        return {"series": list(BEDTIME_SERIES)}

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
        return build_bedtime_playlist(child=child, books=books)

    @router.post("/{child_id}/tales", status_code=201)
    def create_bedtime_tale(
        child_id: str,
        req: CreateBedtimeTaleReq,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> dict[str, object]:
        if req.series_id not in BEDTIME_SERIES_BY_ID:
            raise HTTPException(status_code=422, detail="未知的晚安故事系列")
        try:
            child = repo.get_child(principal.user_id, child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        book = generate_bedtime_tale(
            user_id=principal.user_id,
            child=child,
            book_store=book_store,
            gateway=gateway_for_user(principal.user_id),
            series_id=req.series_id,
            child_day_memory=req.child_day_memory,
            mood=req.mood,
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

    return router

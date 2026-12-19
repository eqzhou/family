"""Authenticated drawing, coloring line-art, restyle, and artwork audio routes."""

from __future__ import annotations

from collections.abc import Callable
from pathlib import Path

from early_learning.api.auth_deps import require_principal, verify_csrf
from early_learning.api.auth_routes import PrincipalDep
from early_learning.api.schemas import (
    ColoringLineartReq,
    MagicCanvasReq,
    RestyleStickerReq,
    SaveSketchReq,
    UpdateStickerAudioReq,
)
from early_learning.artwork import DrawingCreationError, resolve_user_drawing_path
from early_learning.orchestrator.drawing_studio import (
    generate_coloring_lineart,
    restyle_existing_sticker,
    save_raw_sketch_sticker,
)
from early_learning.orchestrator.session import LearningSessionOrchestrator
from early_learning.quota_gateway import QuotaGateway
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from qinzi_hub.domain.models import EarnedSticker
from qinzi_hub.repository.media_store import MediaStore, extract_media_id_from_url
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.repository.stars_store import StarsRepository


def build_drawing_router(
    *,
    repo: SQLiteLearnerRepository,
    orchestrator: LearningSessionOrchestrator,
    gateway_for_user: Callable[[str], QuotaGateway],
    drawings_dir: Path,
    stars_store: StarsRepository | None = None,
    media_store: MediaStore | None = None,
) -> APIRouter:
    """Create APIRouter for Magic Drawing Book endpoints."""
    router = APIRouter(dependencies=[Depends(require_principal), Depends(verify_csrf)])

    @router.post("/api/magic-canvas")
    def create_magic_sticker(principal: PrincipalDep, req: MagicCanvasReq) -> EarnedSticker:
        try:
            repo.get_child(principal.user_id, req.child_id)
            gateway_for_user(principal.user_id).preflight_image()
            return orchestrator.create_magic_sticker(
                principal.user_id,
                child_id=req.child_id,
                number_word=req.number_word,
                color_word=req.color_word,
                noun_word=req.noun_word,
                prep_phrase=req.prep_phrase,
                custom_idea=req.custom_idea,
                sketch_data_url=req.sketch_data_url,
                style=req.style,
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except DrawingCreationError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc

    @router.post("/api/magic-canvas/save-sketch", status_code=201)
    def save_raw_sketch(principal: PrincipalDep, req: SaveSketchReq) -> dict[str, object]:
        try:
            sticker, idemp_key = save_raw_sketch_sticker(
                repo,
                user_id=principal.user_id,
                child_id=req.child_id,
                sketch_data_url=req.sketch_data_url,
                caption=req.caption,
                client_request_id=req.client_request_id,
                drawings_dir=drawings_dir,
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except DrawingCreationError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc

        stars_earned = 0
        if stars_store is not None:
            award = stars_store.award_stars(
                principal.user_id,
                req.child_id,
                delta=1,
                source="drawing_create",
                source_key=idemp_key,
                reason_zh="保存一幅小小手绘画作",
                apply_daily_cap=False,
            )
            stars_earned = award.delta_applied
        return {"sticker": sticker, "stars_earned": stars_earned}

    @router.post("/api/magic-canvas/lineart")
    def create_coloring_lineart(
        principal: PrincipalDep, req: ColoringLineartReq
    ) -> dict[str, str]:
        try:
            repo.get_child(principal.user_id, req.child_id)
            gateway = gateway_for_user(principal.user_id)
            gateway.preflight_image()
            return generate_coloring_lineart(
                gateway,
                user_id=principal.user_id,
                idea=req.idea,
                drawings_dir=drawings_dir,
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except DrawingCreationError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc

    @router.get("/api/stickers/{child_id}")
    def list_stickers(principal: PrincipalDep, child_id: str) -> list[EarnedSticker]:
        try:
            _ = repo.get_child(principal.user_id, child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        return orchestrator.list_child_stickers(principal.user_id, child_id)

    @router.post("/api/stickers/{child_id}/{sticker_id}/restyle", status_code=201)
    def restyle_sticker(
        principal: PrincipalDep,
        child_id: str,
        sticker_id: str,
        req: RestyleStickerReq,
    ) -> EarnedSticker:
        try:
            repo.get_child(principal.user_id, child_id)
            gateway = gateway_for_user(principal.user_id)
            gateway.preflight_image()
            return restyle_existing_sticker(
                repo,
                gateway,
                user_id=principal.user_id,
                child_id=child_id,
                sticker_id=sticker_id,
                style=req.style,
                drawings_dir=drawings_dir,
                allow_legacy_root=principal.is_legacy_owner,
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except DrawingCreationError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc

    @router.patch("/api/stickers/{child_id}/{sticker_id}/audio")
    def update_sticker_audio(
        principal: PrincipalDep,
        child_id: str,
        sticker_id: str,
        req: UpdateStickerAudioReq,
    ) -> EarnedSticker:
        try:
            existing = repo.get_sticker(principal.user_id, child_id, sticker_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        if existing is None:
            raise HTTPException(status_code=404, detail="未找到该画作")

        new_audio_url: str | None = None
        if req.media_id and req.media_id.strip():
            if media_store is None:
                raise HTTPException(status_code=503, detail="私有媒体服务暂不可用")
            found = media_store.get_media(principal.user_id, req.media_id.strip())
            if found is None or found[0].child_id != child_id or found[0].kind != "audio":
                raise HTTPException(status_code=404, detail="未找到有效的语音文件")
            new_audio_url = found[0].url

        old_media_id = extract_media_id_from_url(existing.audio_url)
        new_media_id = extract_media_id_from_url(new_audio_url)
        updated = repo.update_sticker_audio(
            principal.user_id, child_id, sticker_id, new_audio_url
        )
        if updated is None:
            raise HTTPException(status_code=404, detail="未找到该画作")
        if media_store is not None and old_media_id and old_media_id != new_media_id:
            media_store.delete_media_if_unreferenced(principal.user_id, (old_media_id,))
        return updated

    @router.delete("/api/stickers/{child_id}/{sticker_id}")
    def delete_sticker(
        principal: PrincipalDep, child_id: str, sticker_id: str
    ) -> dict[str, object]:
        deleted = orchestrator.delete_child_sticker(
            child_id,
            sticker_id,
            user_id=principal.user_id,
            allow_legacy_root=principal.is_legacy_owner,
        )
        if media_store is not None:
            old_media_id = extract_media_id_from_url(deleted.audio_url)
            if old_media_id:
                media_store.delete_media_if_unreferenced(principal.user_id, (old_media_id,))
        return {"deleted": True}

    @router.get("/api/drawings/{filename}")
    def download_drawing(filename: str, principal: PrincipalDep) -> FileResponse:
        try:
            path = resolve_user_drawing_path(
                drawings_dir,
                user_id=principal.user_id,
                filename=filename,
                allow_legacy_root_fallback=principal.is_legacy_owner,
            )
        except (ValueError, OSError) as exc:
            raise HTTPException(404, detail="未找到画作文件") from exc
        if path is None:
            raise HTTPException(404, detail="未找到画作文件")
        return FileResponse(
            path,
            headers={
                "Cache-Control": "private, no-store",
                "Vary": "Cookie, Origin",
                "X-Content-Type-Options": "nosniff",
            },
        )

    return router

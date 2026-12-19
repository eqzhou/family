"""Authenticated, tenant-isolated private family media upload/stream/delete routes."""

from __future__ import annotations

from early_learning.api.auth_deps import require_principal, verify_csrf
from early_learning.api.auth_routes import PrincipalDep
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from qinzi_hub.repository.media_store import (
    MAX_AUDIO_BYTES,
    MAX_IMAGE_BYTES,
    MediaInUseError,
    MediaKind,
    MediaStore,
    MediaTooLargeError,
    MediaValidationError,
    normalize_mime_type,
)

_ALLOWED_KINDS: frozenset[str] = frozenset({"photo", "audio", "sketch"})


def build_media_router(*, media_store: MediaStore) -> APIRouter:
    """Create /api/media/* router with strict authentication and CSRF enforcement."""
    router = APIRouter()

    @router.post("/api/media/upload", status_code=201)
    async def upload_media(
        principal: PrincipalDep,
        child_id: str = Form(..., min_length=1, max_length=64),
        kind: str = Form(..., min_length=1, max_length=16),
        caption_zh: str = Form(default="", max_length=120),
        file: UploadFile = File(...),  # noqa: B008
        _csrf: None = Depends(verify_csrf),  # noqa: B008
    ) -> dict[str, object]:
        clean_kind = kind.strip().lower()
        if clean_kind not in _ALLOWED_KINDS:
            raise HTTPException(status_code=422, detail="不支持的媒体类别")
        typed_kind: MediaKind = clean_kind  # type: ignore[assignment]
        read_cap = MAX_AUDIO_BYTES if typed_kind == "audio" else MAX_IMAGE_BYTES
        content = await file.read(read_cap + 1)
        if len(content) > read_cap:
            limit_mb = read_cap // (1024 * 1024)
            raise HTTPException(status_code=413, detail=f"文件大小超出限制（上限 {limit_mb}MB）")

        mime_type = normalize_mime_type(file.content_type)
        try:
            record = media_store.save_media(
                user_id=principal.user_id,
                child_id=child_id.strip(),
                kind=typed_kind,
                mime_type=mime_type,
                content=content,
                caption_zh=caption_zh,
            )
        except MediaTooLargeError as exc:
            raise HTTPException(status_code=413, detail=str(exc)) from exc
        except MediaValidationError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except KeyError as exc:
            raise HTTPException(status_code=404, detail="未找到孩子档案") from exc

        return {
            "id": record.id,
            "url": record.url,
            "mime_type": record.mime_type,
            "byte_size": record.byte_size,
            "kind": record.kind,
            "caption_zh": record.caption_zh,
        }

    @router.get("/api/media/{media_id}")
    def read_media(
        media_id: str,
        principal: PrincipalDep,
    ) -> FileResponse:
        found = media_store.get_media(principal.user_id, media_id)
        if found is None:
            raise HTTPException(status_code=404, detail="未找到该媒体文件")
        record, path = found
        return FileResponse(
            path,
            media_type=record.mime_type,
            headers={
                "Cache-Control": "private, max-age=3600",
                "X-Content-Type-Options": "nosniff",
                "Vary": "Cookie, Origin",
            },
        )

    @router.delete("/api/media/{media_id}")
    def delete_media(
        media_id: str,
        principal: PrincipalDep,
        _csrf: None = Depends(verify_csrf),  # noqa: B008
    ) -> dict[str, bool]:
        try:
            deleted = media_store.delete_media(principal.user_id, media_id)
        except MediaInUseError as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc
        if not deleted:
            raise HTTPException(status_code=404, detail="未找到该媒体文件")
        return {"deleted": True}

    _ = require_principal  # Kept explicit in module imports for audit clarity.
    return router

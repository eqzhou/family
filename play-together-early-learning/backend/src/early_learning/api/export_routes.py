"""Parent-scoped household data archive export endpoint."""

from __future__ import annotations

import os
import tempfile
from datetime import UTC, datetime
from pathlib import Path

from early_learning.api.auth_deps import verify_csrf
from early_learning.api.auth_routes import PrincipalDep
from early_learning.api.pin_guard import require_parent_pin_if_locked
from fastapi import APIRouter, Depends, Request
from fastapi.responses import FileResponse
from qinzi_hub.repository.household_export import build_household_export_zip
from qinzi_hub.repository.parent_settings import ParentSettingsRepository
from qinzi_hub.safety.session_auth import DualDimensionRateLimiter
from starlette.background import BackgroundTask


def _cleanup_temp_file(path: Path) -> None:
    try:
        path.unlink(missing_ok=True)
    except OSError:
        pass


def build_export_router(
    *,
    db_path: Path,
    media_dir: Path,
    drawings_dir: Path,
    parent_settings: ParentSettingsRepository | None = None,
    pin_limiter: DualDimensionRateLimiter | None = None,
    trusted_proxy_ips: tuple[str, ...] = (),
) -> APIRouter:
    router = APIRouter(dependencies=[Depends(verify_csrf)])
    limiter = pin_limiter or DualDimensionRateLimiter(
        ip_max_attempts=10, username_max_attempts=5, window_seconds=300.0
    )

    @router.post("/api/parent/export")
    def export_household_archive(principal: PrincipalDep, request: Request) -> FileResponse:
        require_parent_pin_if_locked(
            parent_settings=parent_settings,
            pin_limiter=limiter,
            request=request,
            user_id=principal.user_id,
            trusted_proxy_ips=trusted_proxy_ips,
            detail="已开启家长门禁，请先验证家长 PIN 后再导出数据",
        )
        fd, raw_tmp = tempfile.mkstemp(prefix="family-archive-", suffix=".zip")
        os.close(fd)
        tmp_path = Path(raw_tmp)
        try:
            build_household_export_zip(
                db_path,
                media_dir,
                drawings_dir,
                principal.user_id,
                dest_zip=tmp_path,
            )
        except Exception:
            _cleanup_temp_file(tmp_path)
            raise

        date_tag = datetime.now(UTC).strftime("%Y%m%d")
        filename = f"family-archive-{date_tag}.zip"
        return FileResponse(
            path=tmp_path,
            media_type="application/zip",
            filename=filename,
            headers={
                "Cache-Control": "private, no-store",
                "X-Content-Type-Options": "nosniff",
            },
            background=BackgroundTask(_cleanup_temp_file, tmp_path),
        )

    return router

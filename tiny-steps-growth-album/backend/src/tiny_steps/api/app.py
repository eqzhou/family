"""Standalone FastAPI application for Tiny Steps (小脚印) reusing qinzi-hub platform core."""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from qinzi_hub.domain.auth import Principal
from qinzi_hub.gateway.env_slots import AuthRuntimeConfig, load_auth_runtime_config, load_env_map
from qinzi_hub.repository.auth_repo import AuthRepository
from qinzi_hub.repository.media_store import MediaStore
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.repository.storybook_store import StorybookRepository
from qinzi_hub.safety.session_auth import (
    CSRF_HEADER_NAME,
    SESSION_COOKIE_NAME,
    hash_session_token,
    is_session_expired,
    read_session_cookie,
    utc_now,
    verify_csrf_headers,
)

from tiny_steps.api.routes import build_growth_album_router
from tiny_steps.service import GrowthMilestoneStore


def _resolve_origin(request: Request) -> str:
    proto = (
        request.headers.get("x-forwarded-proto", "").split(",", 1)[0].strip().lower()
        or request.url.scheme.lower()
    )
    host = (
        request.headers.get("x-forwarded-host", "").split(",", 1)[0].strip()
        or request.headers.get("host", "").strip()
        or request.url.netloc
    )
    return f"{proto}://{host}"


def create_app(
    *,
    db_path: Path | None = None,
    auth_config: AuthRuntimeConfig | None = None,
) -> FastAPI:
    """Compose standalone Tiny Steps API sharing the qinzi-hub SQLite & session contract."""
    repo_root = Path(__file__).resolve().parents[4]
    env_map = load_env_map()
    config = auth_config or load_auth_runtime_config(env_map)
    resolved_db = db_path or (repo_root / "data" / "family_learning.db")

    repo = SQLiteLearnerRepository(resolved_db)
    auth_repo = AuthRepository(resolved_db)
    book_store = StorybookRepository(resolved_db)
    stars_store = StarsRepository(resolved_db)
    milestone_store = GrowthMilestoneStore(resolved_db)
    media_store = MediaStore(resolved_db, resolved_db.parent / "media")
    allowed_origins = frozenset(config.csrf_allowed_origins)

    def require_principal(request: Request) -> Principal:
        raw_token = read_session_cookie(request.cookies, cookie_name=SESSION_COOKIE_NAME)
        if not raw_token:
            raise HTTPException(status_code=401, detail="请先登录家庭账号")
        resolved = auth_repo.resolve_session(hash_session_token(raw_token))
        if resolved is None:
            raise HTTPException(status_code=401, detail="请先登录家庭账号")
        principal, session = resolved
        if session.is_revoked or is_session_expired(session.expires_at, now=utc_now()):
            raise HTTPException(status_code=401, detail="会话已过期，请重新登录")
        return principal

    def verify_csrf(request: Request) -> None:
        ok, reason = verify_csrf_headers(
            method=request.method,
            request_origin=_resolve_origin(request),
            origin_header=request.headers.get("origin"),
            referer_header=request.headers.get("referer"),
            requested_with_header=request.headers.get(CSRF_HEADER_NAME),
            allowed_origins=allowed_origins,
            require_origin_or_referer=True,
        )
        if not ok:
            raise HTTPException(status_code=403, detail=reason)

    app = FastAPI(title="Tiny Steps · 小脚印成长时间轴", version="0.1.0")

    @app.exception_handler(KeyError)
    async def not_found_error(_request: Request, _exc: KeyError) -> JSONResponse:
        return JSONResponse(status_code=404, content={"detail": "未找到该资源"})

    @app.middleware("http")
    async def private_cache_headers(request: Request, call_next):
        response = await call_next(request)
        if request.url.path.startswith("/api/") and "cache-control" not in response.headers:
            response.headers["Cache-Control"] = "private, no-store"
        return response

    @app.get("/api/health")
    def healthcheck() -> dict[str, object]:
        return {"ok": True, "product": "tiny-steps-growth-album"}

    app.include_router(
        build_growth_album_router(
            repo=repo,
            milestone_store=milestone_store,
            book_store=book_store,
            stars_store=stars_store,
            media_store=media_store,
            require_principal_dep=require_principal,
            verify_csrf_dep=verify_csrf,
        )
    )
    return app

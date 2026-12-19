"""Standalone FastAPI application for Story Nest (故事窝) reusing qinzi-hub platform core."""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from qinzi_hub.domain.auth import Principal
from qinzi_hub.gateway.env_slots import AuthRuntimeConfig, load_auth_runtime_config, load_env_map
from qinzi_hub.gateway.llm_gateway import LLMGateway, OpenAIAdapter
from qinzi_hub.gateway.quota_wrapper import QuotaLimitedGateway
from qinzi_hub.gateway.tts_cache import CachedTTSService
from qinzi_hub.gateway.tts_styles import ALLOWED_TTS_VOICES
from qinzi_hub.repository.ai_usage_repo import AiUsageRepository
from qinzi_hub.repository.auth_repo import AuthRepository
from qinzi_hub.repository.bedtime_memory_store import BedtimeMemoryStore
from qinzi_hub.repository.media_store import MediaStore
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.repository.storybook_store import StorybookRepository
from qinzi_hub.safety.quota import QuotaExceededError
from qinzi_hub.safety.session_auth import (
    CSRF_HEADER_NAME,
    SESSION_COOKIE_NAME,
    hash_session_token,
    is_session_expired,
    read_session_cookie,
    utc_now,
    verify_csrf_headers,
)

from story_nest.api.routes import build_bedtime_router


class _BedtimeTTSReq(BaseModel):
    text: str = Field(min_length=1, max_length=1200)
    voice: str = Field(default="marin", max_length=32)
    speed: float = Field(default=0.8, ge=0.5, le=1.2)
    style: str = Field(default="theater_bedtime", max_length=32)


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
    gateway: LLMGateway | None = None,
    auth_config: AuthRuntimeConfig | None = None,
) -> FastAPI:
    """Compose standalone Story Nest API sharing the exact same qinzi-hub DB & auth contract."""
    repo_root = Path(__file__).resolve().parents[4]
    env_map = load_env_map()
    config = auth_config or load_auth_runtime_config(env_map)
    resolved_db = db_path or (repo_root / "data" / "family_learning.db")
    resolved_gateway = gateway or OpenAIAdapter()

    repo = SQLiteLearnerRepository(resolved_db)
    auth_repo = AuthRepository(resolved_db)
    usage_repo = AiUsageRepository(resolved_db)
    book_store = StorybookRepository(resolved_db)
    stars_store = StarsRepository(resolved_db)
    memory_store = BedtimeMemoryStore(resolved_db)
    media_store = MediaStore(resolved_db, resolved_db.parent / "media")
    drawings_dir = resolved_db.parent / "drawings"
    tts_cache_dir = resolved_db.parent / "tts_cache"
    allowed_origins = frozenset(config.csrf_allowed_origins)

    def gateway_for_user(user_id: str) -> QuotaLimitedGateway:
        return QuotaLimitedGateway(resolved_gateway, usage_repo, config.to_quota_policy(), user_id)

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

    app = FastAPI(title="Story Nest · 故事窝睡前伴读", version="0.1.0")

    @app.exception_handler(KeyError)
    async def not_found_error(_request: Request, _exc: KeyError) -> JSONResponse:
        return JSONResponse(status_code=404, content={"detail": "未找到该资源"})

    @app.exception_handler(QuotaExceededError)
    async def quota_exceeded(_request: Request, exc: QuotaExceededError) -> JSONResponse:
        res = exc.result
        return JSONResponse(
            status_code=429,
            headers={"Retry-After": str(res.retry_after_seconds)},
            content={"detail": res.message, "code": res.reason, "retry_after_seconds": res.retry_after_seconds},
        )

    @app.middleware("http")
    async def private_cache_headers(request: Request, call_next):
        response = await call_next(request)
        if request.url.path.startswith("/api/") and "cache-control" not in response.headers:
            response.headers["Cache-Control"] = "private, no-store"
        return response

    @app.get("/api/health")
    def healthcheck() -> dict[str, object]:
        return {"ok": True, "product": "story-nest-bedtime-tales"}

    @app.post("/api/bedtime/tts")
    def synthesize_bedtime_tts(request: Request, req: _BedtimeTTSReq) -> Response:
        verify_csrf(request)
        principal = require_principal(request)
        voice = req.voice.strip().lower()
        if voice not in ALLOWED_TTS_VOICES:
            voice = "marin"
        tts_service = CachedTTSService(
            gateway=gateway_for_user(principal.user_id),
            cache_dir=tts_cache_dir / principal.user_id,
            shared_cache_dir=tts_cache_dir / "_shared",
        )
        audio = tts_service.speak(req.text, voice=voice, speed=req.speed, style=req.style)
        if audio is None:
            return Response(status_code=204)
        return Response(
            content=audio,
            media_type="audio/mpeg",
            headers={"Cache-Control": "private, max-age=86400"},
        )

    app.include_router(
        build_bedtime_router(
            repo=repo,
            book_store=book_store,
            gateway_for_user=gateway_for_user,
            stars_store=stars_store,
            memory_store=memory_store,
            media_store=media_store,
            drawings_dir=drawings_dir,
            require_principal_dep=require_principal,
            verify_csrf_dep=verify_csrf,
        )
    )
    return app

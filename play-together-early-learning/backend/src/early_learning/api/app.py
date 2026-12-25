"""FastAPI application composition for authenticated, isolated family learning."""

from __future__ import annotations

import mimetypes
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from early_learning.agents.storybook_rendering import recover_storybooks
from early_learning.api.account_routes import build_account_router
from early_learning.api.admin_routes import build_admin_router
from early_learning.api.auth_deps import (
    AuthContext,
    install_auth_context,
    require_principal,
    verify_csrf,
)
from early_learning.api.auth_routes import build_auth_router
from early_learning.api.body_limit import MaxBodySizeMiddleware
from early_learning.api.content_routes import build_content_router
from early_learning.api.english_routes import build_english_router
from early_learning.api.export_routes import build_export_router
from early_learning.api.insights_routes import build_insights_router
from early_learning.api.learning_routes import build_learning_router
from early_learning.api.media_routes import build_media_router
from early_learning.api.progress_routes import build_progress_router
from early_learning.api.startup import hydrate_gateway_daily_budget
from early_learning.api.w4a_routes import build_w4a_router
from early_learning.english_engine.theater_collection_store import TheaterCollectionStore
from early_learning.orchestrator.session import LearningSessionOrchestrator
from early_learning.quota_gateway import QuotaGateway
from family_moments.api.routes import build_family_moments_router
from family_moments.store import FamilyMomentsStore
from fastapi import FastAPI, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from qinzi_hub.gateway.env_slots import AuthRuntimeConfig, load_auth_runtime_config, load_env_map
from qinzi_hub.gateway.llm_gateway import LLMGateway, OpenAIAdapter
from qinzi_hub.repository.achievement_store import AchievementStore
from qinzi_hub.repository.ai_usage_repo import AiUsageRepository
from qinzi_hub.repository.auth_repo import AuthRepository
from qinzi_hub.repository.bedtime_memory_store import BedtimeMemoryStore
from qinzi_hub.repository.coplay_store import CoPlayStore
from qinzi_hub.repository.media_store import MediaStore
from qinzi_hub.repository.parent_settings import ParentSettingsRepository
from qinzi_hub.repository.progress_store import ProgressRepository
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.repository.storybook_store import StorybookRepository
from qinzi_hub.safety.quota import QuotaExceededError
from qinzi_hub.safety.rate_limit_store import SQLiteDualDimensionRateLimiter
from qinzi_hub.safety.session_auth import is_secure_request, set_session_cookie
from starlette.middleware.base import RequestResponseEndpoint
from starlette.responses import Response
from story_nest.api.routes import build_bedtime_router
from tiny_steps.api.routes import build_growth_album_router
from tiny_steps.service import GrowthMilestoneStore
from weekend_outing.api.routes import build_weekend_outing_router
from weekend_outing.store import WeekendOutingStore, cleanup_child_from_outing_plans

mimetypes.add_type("image/webp", ".webp")
mimetypes.add_type("application/manifest+json", ".webmanifest")


def create_app(
    *,
    db_path: Path | None = None,
    gateway: LLMGateway | None = None,
    web_dist_dir: Path | None = None,
    access_passcode: str | None = None,
    auth_config: AuthRuntimeConfig | None = None,
) -> FastAPI:
    repo_root = Path(__file__).resolve().parents[5]
    env_map = load_env_map()
    if access_passcode is not None:
        env_map["REGISTRATION_INVITE_CODE"] = access_passcode
        env_map["FAMILY_ACCESS_CODE"] = access_passcode
    config = auth_config or load_auth_runtime_config(env_map)
    resolved_db = db_path or (repo_root / "data" / "family_learning.db")
    resolved_gateway = gateway or OpenAIAdapter()
    default_pin = env_map.get("PARENT_DEFAULT_PIN", "1234")
    repo = SQLiteLearnerRepository(
        resolved_db, default_pin=default_pin, child_cleanup_hooks=(cleanup_child_from_outing_plans,)
    )
    parent_settings = ParentSettingsRepository(resolved_db, default_pin=default_pin)
    auth_repo = AuthRepository(resolved_db)
    usage = AiUsageRepository(resolved_db)
    book_store = StorybookRepository(resolved_db)
    stars_store = StarsRepository(resolved_db)
    progress_store = ProgressRepository(resolved_db)
    milestone_store = GrowthMilestoneStore(resolved_db)
    moments_store = FamilyMomentsStore(resolved_db)
    outing_store = WeekendOutingStore(resolved_db)
    theater_collection_store = TheaterCollectionStore(resolved_db)
    media_store = MediaStore(resolved_db, resolved_db.parent / "media")
    bedtime_memory_store = BedtimeMemoryStore(resolved_db)
    achievement_store = AchievementStore(resolved_db)
    coplay_store = CoPlayStore(resolved_db)
    pin_limiter = SQLiteDualDimensionRateLimiter(
        resolved_db, scope="pin", ip_max_attempts=10, username_max_attempts=5, window_seconds=300.0
    )
    auth_limiter = SQLiteDualDimensionRateLimiter(resolved_db, scope="auth")
    drawings_dir = resolved_db.parent / "drawings"
    drawings_dir.mkdir(parents=True, exist_ok=True)

    default_quota_policy = config.to_quota_policy()

    def gateway_for_user(user_id: str) -> QuotaGateway:
        return QuotaGateway(
            resolved_gateway,
            usage,
            default_quota_policy,
            user_id,
            default_policy=default_quota_policy,
        )

    orchestrator = LearningSessionOrchestrator(
        repo,
        resolved_gateway,
        drawings_dir,
        gateway_for_user=gateway_for_user,
        stars_store=stars_store,
        progress_store=progress_store,
    )

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        await run_in_threadpool(hydrate_gateway_daily_budget, resolved_db, resolved_gateway)
        await run_in_threadpool(recover_storybooks, book_store, repo, auth_repo)
        await run_in_threadpool(stars_store.backfill_all_legacy_children)
        yield

    app = FastAPI(title="Family AI Early Learning Hub", version="0.3.0", lifespan=lifespan)
    install_auth_context(
        app,
        AuthContext(
            auth_repo,
            session_ttl_days=config.session_ttl_days,
            csrf_allowed_origins=frozenset(config.csrf_allowed_origins),
            require_origin_or_referer=True,
        ),
    )
    app.add_middleware(GZipMiddleware, minimum_size=1024)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[origin for origin in config.csrf_allowed_origins if origin != "*"],
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Content-Type", "X-Requested-With", "X-Parent-Pin"],
    )

    @app.exception_handler(RequestValidationError)
    async def invalid_request(request: Request, exc: RequestValidationError) -> JSONResponse:
        return JSONResponse(status_code=422, content={"detail": "请求参数不合法，请检查输入内容"})

    @app.exception_handler(KeyError)
    async def missing_resource(request: Request, exc: KeyError) -> JSONResponse:
        return JSONResponse(status_code=404, content={"detail": "未找到该资源"})

    @app.exception_handler(QuotaExceededError)
    async def quota_exceeded(request: Request, exc: QuotaExceededError) -> JSONResponse:
        result = exc.result
        return JSONResponse(
            status_code=429,
            headers={"Retry-After": str(result.retry_after_seconds)},
            content={
                "detail": result.message,
                "code": result.reason,
                "retry_after_seconds": result.retry_after_seconds,
                "quota": result.quota.model_dump(),
            },
        )

    @app.exception_handler(HTTPException)
    async def http_error(request: Request, exc: HTTPException) -> JSONResponse:
        body = {"detail": exc.detail}
        if exc.status_code == 429:
            body.update(
                code="rate_limited",
                retry_after_seconds=int((exc.headers or {}).get("Retry-After", "300")),
            )
        return JSONResponse(status_code=exc.status_code, content=body, headers=exc.headers)

    @app.middleware("http")
    async def cache_headers(request: Request, call_next: RequestResponseEndpoint) -> Response:
        response = await call_next(request)
        token = getattr(request.state, "renewed_session_token", None)
        if token and "set-cookie" not in response.headers:
            set_session_cookie(
                response,
                token,
                max_age_seconds=config.session_ttl_days * 86400,
                secure=is_secure_request(
                    request.url.scheme, request.headers.get("x-forwarded-proto")
                ),
            )
        path = request.url.path
        if path.startswith("/api/") and "cache-control" not in response.headers:
            response.headers["Cache-Control"] = "private, no-store"
        elif request.method in ("GET", "HEAD") and response.status_code in (200, 304):
            content_type = response.headers.get("content-type", "")
            if path.startswith(("/assets/", "/illustrations/")):
                if response.status_code == 200:
                    response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
            elif path in ("/", "/index.html") or content_type.startswith("text/html"):
                response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
                response.headers["Pragma"] = "no-cache"
                response.headers["Expires"] = "0"
        return response

    # Registered after BaseHTTPMiddleware so oversized payloads are rejected with 413 before buffering.
    app.add_middleware(MaxBodySizeMiddleware)

    @app.get("/robots.txt", response_class=PlainTextResponse)
    def robots_txt() -> str:
        return "User-agent: *\nDisallow: /\n"

    @app.get("/api/health")
    def healthcheck() -> dict[str, bool]:
        return {"ok": True}

    app.include_router(build_auth_router(auth_repo, usage, config, limiter=auth_limiter))
    app.include_router(
        build_account_router(
            auth_repo, parent_settings, config.trusted_proxy_ips, pin_limiter=pin_limiter
        )
    )
    app.include_router(build_export_router(db_path=resolved_db, media_dir=resolved_db.parent / "media", drawings_dir=drawings_dir, parent_settings=parent_settings, pin_limiter=pin_limiter, trusted_proxy_ips=config.trusted_proxy_ips))
    app.include_router(build_admin_router(auth_repo, usage, config))
    app.include_router(
        build_learning_router(
            repo=repo,
            orchestrator=orchestrator,
            gateway_for_user=gateway_for_user,
            drawings_dir=drawings_dir,
            tts_cache_dir=resolved_db.parent / "tts_cache",
            auth_repo=auth_repo,
            usage=usage,
            config=config,
            parent_settings=parent_settings,
            stars_store=stars_store,
            media_store=media_store,
            achievement_store=achievement_store,
            pin_limiter=pin_limiter,
        )
    )
    app.include_router(
        build_w4a_router(
            db_path=resolved_db,
            repo=repo,
            stars_store=stars_store,
            achievement_store=achievement_store,
            coplay_store=coplay_store,
            parent_settings=parent_settings,
            pin_limiter=pin_limiter,
            trusted_proxy_ips=config.trusted_proxy_ips,
        )
    )
    app.include_router(build_media_router(media_store=media_store))
    app.include_router(
        build_content_router(
            repo=repo,
            book_store=book_store,
            gateway_for_user=gateway_for_user,
            drawings_dir=drawings_dir,
            stars_store=stars_store,
        )
    )
    app.include_router(
        build_english_router(
            repo=repo,
            gateway_for_user=gateway_for_user,
            stars_store=stars_store,
            theater_collection_store=theater_collection_store,
        )
    )
    app.include_router(build_insights_router(repo=repo))
    app.include_router(
        build_progress_router(
            stars_store=stars_store,
            progress_store=progress_store,
            parent_settings=parent_settings,
            pin_limiter=pin_limiter,
            trusted_proxy_ips=config.trusted_proxy_ips,
        )
    )
    app.include_router(
        build_bedtime_router(
            repo=repo,
            book_store=book_store,
            gateway_for_user=gateway_for_user,
            require_principal_dep=require_principal,
            verify_csrf_dep=verify_csrf,
            stars_store=stars_store,
            memory_store=bedtime_memory_store,
            media_store=media_store,
            drawings_dir=drawings_dir,
        )
    )
    app.include_router(
        build_growth_album_router(
            repo=repo,
            milestone_store=milestone_store,
            book_store=book_store,
            require_principal_dep=require_principal,
            verify_csrf_dep=verify_csrf,
            stars_store=stars_store,
            media_store=media_store,
        )
    )
    app.include_router(
        build_family_moments_router(
            repo=repo,
            moments_store=moments_store,
            require_principal_dep=require_principal,
            verify_csrf_dep=verify_csrf,
            stars_store=stars_store,
            media_store=media_store,
        )
    )
    app.include_router(
        build_weekend_outing_router(
            repo=repo,
            outing_store=outing_store,
            gateway_for_user=gateway_for_user,
            require_principal_dep=require_principal,
            verify_csrf_dep=verify_csrf,
            stars_store=stars_store,
            media_store=media_store,
        )
    )
    dist = web_dist_dir or (repo_root / "play-together-early-learning" / "web" / "dist")
    if dist.is_dir():
        app.mount("/", StaticFiles(directory=str(dist), html=True), name="web_spa")
    return app


def __getattr__(name: str) -> FastAPI:
    if name == "app":
        app = create_app()
        globals()["app"] = app
        return app
    raise AttributeError(name)

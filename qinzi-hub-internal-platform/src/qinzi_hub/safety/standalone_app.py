"""Shared FastAPI security baseline for standalone companion product apps on qinzi-hub."""

from __future__ import annotations

from collections.abc import Callable
from datetime import datetime

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from qinzi_hub.domain.auth import Principal
from qinzi_hub.gateway.env_slots import AuthRuntimeConfig
from qinzi_hub.repository.auth_repo import AuthRepository
from qinzi_hub.safety.body_limit import MaxBodySizeMiddleware
from qinzi_hub.safety.quota import QuotaExceededError
from qinzi_hub.safety.session_auth import (
    CSRF_HEADER_NAME,
    SESSION_COOKIE_NAME,
    compute_session_expiry,
    format_utc_iso,
    hash_session_token,
    is_secure_request,
    is_session_expired,
    parse_utc_iso,
    read_session_cookie,
    set_session_cookie,
    should_renew_session,
    utc_now,
    verify_csrf_headers,
)

LAST_SEEN_TOUCH_INTERVAL_SECONDS = 15 * 60
CORS_ALLOW_HEADERS: tuple[str, ...] = ("Content-Type", "X-Requested-With", "X-Parent-Pin")


def resolve_request_origin(request: Request) -> str:
    """Resolve external origin (respecting reverse-proxy forwarded headers)."""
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


def _should_touch_last_seen(
    last_seen_at: str,
    *,
    now: datetime,
    min_interval_seconds: int = LAST_SEEN_TOUCH_INTERVAL_SECONDS,
) -> bool:
    if not last_seen_at:
        return True
    try:
        previous = parse_utc_iso(last_seen_at)
    except ValueError:
        return True
    return (now - previous).total_seconds() >= min_interval_seconds


def configure_standalone_app(
    app: FastAPI,
    *,
    auth_repo: AuthRepository,
    config: AuthRuntimeConfig,
    include_quota_handler: bool = False,
) -> tuple[Callable[..., Principal], Callable[..., None]]:
    """Install shared CORS, body limit, cache headers, error handlers, and auth/CSRF deps."""
    allowed_origins = frozenset(config.csrf_allowed_origins)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=[origin for origin in config.csrf_allowed_origins if origin != "*"],
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=list(CORS_ALLOW_HEADERS),
    )

    @app.exception_handler(KeyError)
    async def not_found_error(_request: Request, _exc: KeyError) -> JSONResponse:
        return JSONResponse(status_code=404, content={"detail": "未找到该资源"})

    if include_quota_handler:

        @app.exception_handler(QuotaExceededError)
        async def quota_exceeded(_request: Request, exc: QuotaExceededError) -> JSONResponse:
            res = exc.result
            return JSONResponse(
                status_code=429,
                headers={"Retry-After": str(res.retry_after_seconds)},
                content={
                    "detail": res.message,
                    "code": res.reason,
                    "retry_after_seconds": res.retry_after_seconds,
                },
            )

    @app.middleware("http")
    async def private_cache_and_renewal_headers(request: Request, call_next):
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
        if request.url.path.startswith("/api/") and "cache-control" not in response.headers:
            response.headers["Cache-Control"] = "private, no-store"
        return response

    # Registered after BaseHTTPMiddleware so oversized payloads fail fast with 413 before buffering.
    app.add_middleware(MaxBodySizeMiddleware)

    def require_principal(request: Request) -> Principal:
        raw_token = read_session_cookie(request.cookies, cookie_name=SESSION_COOKIE_NAME)
        if not raw_token:
            raise HTTPException(status_code=401, detail="请先登录家庭账号")
        resolved = auth_repo.resolve_session(hash_session_token(raw_token))
        if resolved is None:
            raise HTTPException(status_code=401, detail="请先登录家庭账号")
        principal, session = resolved
        now = utc_now()
        if session.is_revoked or is_session_expired(session.expires_at, now=now):
            raise HTTPException(status_code=401, detail="会话已过期，请重新登录")

        if principal.session_id != session.id:
            principal = principal.model_copy(update={"session_id": session.id})

        now_iso = format_utc_iso(now)
        if should_renew_session(session.expires_at, ttl_days=config.session_ttl_days, now=now):
            new_expiry = compute_session_expiry(config.session_ttl_days, now=now)
            auth_repo.renew_session(
                session.id,
                new_expires_at=format_utc_iso(new_expiry),
                last_seen_at=now_iso,
            )
            request.state.renewed_session_token = raw_token
        elif _should_touch_last_seen(session.last_seen_at, now=now):
            auth_repo.touch_session_seen(session.id, last_seen_at=now_iso)

        request.state.principal = principal
        return principal

    def verify_csrf(request: Request) -> None:
        ok, reason = verify_csrf_headers(
            method=request.method,
            request_origin=resolve_request_origin(request),
            origin_header=request.headers.get("origin"),
            referer_header=request.headers.get("referer"),
            requested_with_header=request.headers.get(CSRF_HEADER_NAME),
            allowed_origins=allowed_origins,
            require_origin_or_referer=True,
        )
        if not ok:
            raise HTTPException(status_code=403, detail=reason)

    return require_principal, verify_csrf


__all__ = [
    "CORS_ALLOW_HEADERS",
    "configure_standalone_app",
    "resolve_request_origin",
]

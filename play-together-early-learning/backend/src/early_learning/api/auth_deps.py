"""FastAPI authentication, authorization, sliding-session, and CSRF dependencies."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from typing import Annotated, Protocol

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from qinzi_hub.domain.auth import AuthSession, Principal
from qinzi_hub.safety.session_auth import (
    CSRF_HEADER_NAME,
    DEFAULT_SESSION_TTL_DAYS,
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


class SessionLookupPort(Protocol):
    """Minimal persistence port required by FastAPI auth dependencies."""

    def resolve_session(self, token_hash: str) -> tuple[Principal, AuthSession] | None: ...

    def renew_session(
        self,
        session_id: str,
        *,
        new_expires_at: str,
        last_seen_at: str,
    ) -> None: ...


@dataclass(frozen=True, slots=True)
class AuthContext:
    """Application-level authentication context attached to ``app.state.auth_context``."""

    session_store: SessionLookupPort
    session_ttl_days: int = DEFAULT_SESSION_TTL_DAYS
    cookie_name: str = SESSION_COOKIE_NAME
    csrf_allowed_origins: frozenset[str] = field(default_factory=frozenset)
    require_origin_or_referer: bool = False


def install_auth_context(app: FastAPI, context: AuthContext) -> None:
    """Register AuthContext on the FastAPI app instance."""
    app.state.auth_context = context


def _get_auth_context(request: Request) -> AuthContext | None:
    return getattr(request.app.state, "auth_context", None)


def extract_session_token(
    request: Request,
    *,
    cookie_name: str | None = None,
) -> str | None:
    """Extract the raw session cookie token from the incoming request."""
    ctx = _get_auth_context(request)
    effective_name = cookie_name or (ctx.cookie_name if ctx is not None else SESSION_COOKIE_NAME)
    return read_session_cookie(request.cookies, cookie_name=effective_name)


def resolve_request_origin(request: Request) -> str:
    """Resolve external origin (respecting reverse-proxy forwarded headers)."""
    forwarded_proto = request.headers.get("x-forwarded-proto", "")
    scheme = (
        forwarded_proto.split(",", 1)[0].strip().lower()
        if forwarded_proto.strip()
        else request.url.scheme.lower()
    )
    forwarded_host = request.headers.get("x-forwarded-host", "")
    host = (
        forwarded_host.split(",", 1)[0].strip()
        if forwarded_host.strip()
        else (request.headers.get("host", "").strip() or request.url.netloc)
    )
    return f"{scheme}://{host}"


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


def get_optional_principal(request: Request, response: Response) -> Principal | None:
    """Resolve current authenticated Principal from session cookie, performing sliding renewal."""
    ctx = _get_auth_context(request)
    if ctx is None:
        return None
    raw_token = read_session_cookie(request.cookies, cookie_name=ctx.cookie_name)
    if not raw_token:
        return None

    token_hash = hash_session_token(raw_token)
    resolved = ctx.session_store.resolve_session(token_hash)
    if resolved is None:
        return None

    principal, session = resolved
    now = utc_now()
    if session.is_revoked or is_session_expired(session.expires_at, now=now):
        return None

    if principal.session_id != session.id:
        principal = principal.model_copy(update={"session_id": session.id})

    now_iso = format_utc_iso(now)
    if should_renew_session(session.expires_at, ttl_days=ctx.session_ttl_days, now=now):
        new_expiry = compute_session_expiry(ctx.session_ttl_days, now=now)
        ctx.session_store.renew_session(
            session.id,
            new_expires_at=format_utc_iso(new_expiry),
            last_seen_at=now_iso,
        )
        request.state.renewed_session_token = raw_token
        set_session_cookie(
            response,
            raw_token,
            max_age_seconds=ctx.session_ttl_days * 86400,
            secure=is_secure_request(request.url.scheme, request.headers.get("x-forwarded-proto")),
            cookie_name=ctx.cookie_name,
        )
    elif _should_touch_last_seen(session.last_seen_at, now=now):
        touch = getattr(ctx.session_store, "touch_session_seen", None)
        if callable(touch):
            touch(session.id, last_seen_at=now_iso)

    request.state.principal = principal
    return principal


def require_principal(request: Request, response: Response) -> Principal:
    """FastAPI dependency requiring an authenticated user session (401 otherwise)."""
    principal = get_optional_principal(request, response)
    if principal is None:
        raise HTTPException(status_code=401, detail="请先登录账号")
    return principal


def require_admin(
    principal: Annotated[Principal, Depends(require_principal)],
) -> Principal:
    """FastAPI dependency requiring an authenticated administrator (403 for members)."""
    if not principal.is_admin:
        raise HTTPException(status_code=403, detail="仅管理员可执行此操作")
    return principal


def verify_csrf(request: Request) -> None:
    """FastAPI dependency enforcing same-origin + custom header CSRF protection on mutations."""
    ctx = _get_auth_context(request)
    ok, reason = verify_csrf_headers(
        method=request.method,
        request_origin=resolve_request_origin(request),
        origin_header=request.headers.get("origin"),
        referer_header=request.headers.get("referer"),
        requested_with_header=request.headers.get(CSRF_HEADER_NAME),
        allowed_origins=ctx.csrf_allowed_origins if ctx is not None else frozenset(),
        require_origin_or_referer=ctx.require_origin_or_referer if ctx is not None else False,
    )
    if not ok:
        raise HTTPException(status_code=403, detail=reason)

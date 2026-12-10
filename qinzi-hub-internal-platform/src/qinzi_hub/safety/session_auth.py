"""Session token hashing, 90-day sliding renewal, dual-dimension rate limiting, CSRF & cookies."""

from __future__ import annotations

import hashlib
import hmac
import math
import secrets
import threading
import time
from collections.abc import Mapping
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import urlsplit

SESSION_COOKIE_NAME = "family_session"
LEGACY_COOKIE_NAME = "family_access_token"
DEFAULT_SESSION_TTL_DAYS = 90
SLIDING_RENEW_THRESHOLD_RATIO = 0.5
CSRF_HEADER_NAME = "X-Requested-With"
CSRF_SAFE_METHODS = frozenset({"GET", "HEAD", "OPTIONS"})


def _ensure_utc(dt: datetime) -> datetime:
    return dt.replace(tzinfo=UTC) if dt.tzinfo is None else dt.astimezone(UTC)


def utc_now() -> datetime:
    """Return current timezone-aware UTC datetime."""
    return datetime.now(UTC)


def format_utc_iso(dt: datetime) -> str:
    """Serialize datetime as canonical UTC ISO-8601 string with ``Z`` suffix."""
    return _ensure_utc(dt).isoformat(timespec="seconds").replace("+00:00", "Z")


def parse_utc_iso(raw: str) -> datetime:
    """Parse an ISO-8601 timestamp (treating naive values as UTC)."""
    cleaned = raw.strip()
    if cleaned.endswith("Z"):
        cleaned = cleaned[:-1] + "+00:00"
    return _ensure_utc(datetime.fromisoformat(cleaned))


def generate_session_token() -> str:
    """Generate a high-entropy URL-safe session token (256 bits)."""
    return secrets.token_urlsafe(32)


def hash_session_token(raw_token: str) -> str:
    """Compute irreversible SHA-256 hex digest stored in ``auth_sessions.token_hash``."""
    return hashlib.sha256(raw_token.strip().encode("utf-8")).hexdigest()


def verify_session_token(raw_token: str, stored_hash: str) -> bool:
    """Verify raw cookie token against stored SHA-256 hex digest in constant time."""
    if not raw_token or not stored_hash:
        return False
    return hmac.compare_digest(
        hash_session_token(raw_token).encode("ascii"),
        stored_hash.strip().lower().encode("ascii"),
    )


def compute_session_expiry(
    ttl_days: int = DEFAULT_SESSION_TTL_DAYS, *, now: datetime | None = None
) -> datetime:
    """Compute absolute UTC expiry timestamp for a new or renewed session."""
    return _ensure_utc(now or utc_now()) + timedelta(days=max(1, ttl_days))


def is_session_expired(expires_at: str | datetime, *, now: datetime | None = None) -> bool:
    """Return True if the session has already reached or passed its expiry."""
    ref = _ensure_utc(now or utc_now())
    try:
        exp = parse_utc_iso(expires_at) if isinstance(expires_at, str) else _ensure_utc(expires_at)
    except ValueError:
        return True
    return exp <= ref


def should_renew_session(
    expires_at: str | datetime,
    *,
    ttl_days: int = DEFAULT_SESSION_TTL_DAYS,
    renew_threshold_ratio: float = SLIDING_RENEW_THRESHOLD_RATIO,
    now: datetime | None = None,
) -> bool:
    """Return True when an active session has entered its sliding renewal window."""
    ref = _ensure_utc(now or utc_now())
    try:
        exp = parse_utc_iso(expires_at) if isinstance(expires_at, str) else _ensure_utc(expires_at)
    except ValueError:
        return False
    remaining = (exp - ref).total_seconds()
    if remaining <= 0:
        return False
    ratio = min(max(renew_threshold_ratio, 0.05), 0.95)
    return remaining <= max(1, ttl_days) * 86400 * ratio


class DualDimensionRateLimiter:
    """Sliding-window brute-force limiter tracking both client IP and normalized username."""

    def __init__(
        self,
        *,
        ip_max_attempts: int = 12,
        username_max_attempts: int = 8,
        window_seconds: float = 300.0,
        max_tracked_keys: int = 1024,
    ) -> None:
        self._ip_max = max(1, ip_max_attempts)
        self._user_max = max(1, username_max_attempts)
        self._window = max(1.0, window_seconds)
        self._max_keys = max(16, max_tracked_keys)
        self._ip_failures: dict[str, list[float]] = {}
        self._user_failures: dict[str, list[float]] = {}
        self._lock = threading.Lock()

    def _prune_bucket_locked(self, store: dict[str, list[float]], ts: float) -> None:
        if len(store) < self._max_keys:
            return
        stale = [
            key
            for key, stamps in store.items()
            if not any(ts - stamp < self._window for stamp in stamps)
        ]
        for key in stale:
            store.pop(key, None)

    def _recent_locked(
        self, store: dict[str, list[float]], key: str, ts: float
    ) -> list[float]:
        recent = [stamp for stamp in store.get(key, []) if ts - stamp < self._window]
        if recent:
            store[key] = recent
        else:
            store.pop(key, None)
        return recent

    def _retry_after(self, recent: list[float], ts: float) -> int:
        if not recent:
            return 0
        oldest = min(recent)
        return max(1, math.ceil(self._window - (ts - oldest)))

    def check(
        self,
        client_ip: str,
        username: str = "",
        *,
        now: float | None = None,
    ) -> tuple[bool, int]:
        """Return ``(allowed, retry_after_seconds)`` across both IP and username dimensions."""
        ts = now if now is not None else time.monotonic()
        ip_key = (client_ip or "unknown").strip() or "unknown"
        user_key = username.strip().lower()
        with self._lock:
            ip_recent = self._recent_locked(self._ip_failures, ip_key, ts)
            retry_ip = self._retry_after(ip_recent, ts) if len(ip_recent) >= self._ip_max else 0

            retry_user = 0
            if user_key:
                user_recent = self._recent_locked(self._user_failures, user_key, ts)
                if len(user_recent) >= self._user_max:
                    retry_user = self._retry_after(user_recent, ts)

            retry = max(retry_ip, retry_user)
            return (retry == 0, retry)

    def is_limited(
        self,
        client_ip: str,
        username: str = "",
        *,
        now: float | None = None,
    ) -> bool:
        allowed, _ = self.check(client_ip, username, now=now)
        return not allowed

    def record_failure(
        self,
        client_ip: str,
        username: str = "",
        *,
        now: float | None = None,
    ) -> None:
        """Record a failed login/registration attempt against both IP and username buckets."""
        ts = now if now is not None else time.monotonic()
        ip_key = (client_ip or "unknown").strip() or "unknown"
        user_key = username.strip().lower()
        with self._lock:
            self._prune_bucket_locked(self._ip_failures, ts)
            ip_recent = self._recent_locked(self._ip_failures, ip_key, ts)
            ip_recent.append(ts)
            self._ip_failures[ip_key] = ip_recent

            if user_key:
                self._prune_bucket_locked(self._user_failures, ts)
                user_recent = self._recent_locked(self._user_failures, user_key, ts)
                user_recent.append(ts)
                self._user_failures[user_key] = user_recent

    def record_success(self, client_ip: str, username: str = "") -> None:
        """Clear username failures on login success while keeping IP spray protection intact."""
        del client_ip  # Intentionally do not reset IP bucket on success to prevent spray bypass.
        user_key = username.strip().lower()
        if not user_key:
            return
        with self._lock:
            self._user_failures.pop(user_key, None)


def normalize_origin(raw_url: str | None) -> str | None:
    """Normalize an Origin or Referer URL into ``scheme://host[:non-default-port]``."""
    if not raw_url:
        return None
    cleaned = raw_url.strip()
    if not cleaned or cleaned.lower() == "null":
        return None
    parsed = urlsplit(cleaned)
    scheme = parsed.scheme.lower()
    if scheme not in ("http", "https") or not parsed.hostname:
        return None
    host = parsed.hostname.lower()
    try:
        port = parsed.port
    except ValueError:
        return None
    if ":" in host:  # IPv6 literal
        host = f"[{host}]"
    is_default = (scheme == "http" and port == 80) or (scheme == "https" and port == 443)
    if port is not None and not is_default:
        return f"{scheme}://{host}:{port}"
    return f"{scheme}://{host}"


def verify_csrf_headers(
    *,
    method: str,
    request_origin: str,
    origin_header: str | None,
    referer_header: str | None,
    requested_with_header: str | None,
    allowed_origins: set[str] | frozenset[str] = frozenset(),
    require_origin_or_referer: bool = False,
) -> tuple[bool, str]:
    """Verify same-origin CSRF defense via ``Origin``/``Referer`` and ``X-Requested-With``."""
    if method.upper() in CSRF_SAFE_METHODS:
        return True, ""

    if not (requested_with_header or "").strip():
        return False, "缺少 CSRF 防护请求头 X-Requested-With"

    trusted: set[str] = set()
    req_norm = normalize_origin(request_origin)
    if req_norm:
        trusted.add(req_norm)
    for item in allowed_origins:
        norm = normalize_origin(item)
        if norm:
            trusted.add(norm)

    if origin_header is not None and origin_header.strip() != "":
        origin_norm = normalize_origin(origin_header)
        if origin_norm is None or origin_norm not in trusted:
            return False, "跨站请求来源未获授权 (Origin mismatch)"
        return True, ""

    if referer_header is not None and referer_header.strip() != "":
        referer_norm = normalize_origin(referer_header)
        if referer_norm is None or referer_norm not in trusted:
            return False, "跨站请求来源未获授权 (Referer mismatch)"
        return True, ""

    if require_origin_or_referer:
        return False, "缺少同源校验请求头 (Origin/Referer)"
    return True, ""


def is_secure_request(scheme: str, forwarded_proto: str | None = None) -> bool:
    """Return True when the external client connection uses HTTPS."""
    if forwarded_proto:
        first_proto = forwarded_proto.split(",", 1)[0].strip().lower()
        if first_proto:
            return first_proto == "https"
    return scheme.strip().lower() == "https"


def extract_client_ip(client_host: str | None, x_forwarded_for: str | None = None) -> str:
    """Extract rightmost proxy hop from X-Forwarded-For (single reverse proxy) or client host."""
    if x_forwarded_for:
        hops = [hop.strip() for hop in x_forwarded_for.split(",") if hop.strip()]
        if hops:
            return hops[-1]
    return (client_host or "").strip() or "unknown"


def read_session_cookie(
    cookies: Mapping[str, str],
    *,
    cookie_name: str = SESSION_COOKIE_NAME,
) -> str | None:
    """Read and trim the session cookie value if present."""
    raw = cookies.get(cookie_name)
    if not raw:
        return None
    trimmed = raw.strip()
    return trimmed or None


def set_session_cookie(
    response: Any,
    token: str,
    *,
    max_age_seconds: int = DEFAULT_SESSION_TTL_DAYS * 86400,
    secure: bool = False,
    cookie_name: str = SESSION_COOKIE_NAME,
    path: str = "/",
) -> None:
    """Write HttpOnly + SameSite=Lax session cookie onto a FastAPI/Starlette Response."""
    response.set_cookie(
        key=cookie_name,
        value=token,
        max_age=max(60, max_age_seconds),
        httponly=True,
        samesite="lax",
        secure=secure,
        path=path,
    )


def clear_session_cookie(
    response: Any,
    *,
    secure: bool = False,
    cookie_name: str = SESSION_COOKIE_NAME,
    clear_legacy_cookie: bool = True,
    path: str = "/",
) -> None:
    """Expire the session cookie (and optional legacy gate cookie) on logout."""
    opts = {"path": path, "httponly": True, "samesite": "lax", "secure": secure}
    response.delete_cookie(key=cookie_name, **opts)
    if clear_legacy_cookie and cookie_name != LEGACY_COOKIE_NAME:
        response.delete_cookie(key=LEGACY_COOKIE_NAME, **opts)

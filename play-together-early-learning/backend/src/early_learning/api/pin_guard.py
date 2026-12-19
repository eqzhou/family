"""Shared rate-limited Parent PIN verification helper across learning & W4A routers."""

from __future__ import annotations

from fastapi import HTTPException, Request
from qinzi_hub.repository.parent_settings import ParentSettingsRepository
from qinzi_hub.safety.session_auth import DualDimensionRateLimiter, extract_client_ip


def extract_pin_client_ip(request: Request, trusted_proxy_ips: tuple[str, ...]) -> str:
    return extract_client_ip(
        request.client.host if request.client else None,
        request.headers.get("x-forwarded-for"),
        trusted_proxies=trusted_proxy_ips,
    )


def check_pin_rate_limit(
    limiter: DualDimensionRateLimiter,
    request: Request,
    user_id: str,
    trusted_proxy_ips: tuple[str, ...],
) -> str:
    ip = extract_pin_client_ip(request, trusted_proxy_ips)
    allowed, retry = limiter.check(ip, f"pin:{user_id}")
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail="家长 PIN 尝试次数过多，请稍后再试",
            headers={"Retry-After": str(retry)},
        )
    return ip


def require_parent_pin_if_locked(
    *,
    parent_settings: ParentSettingsRepository | None,
    pin_limiter: DualDimensionRateLimiter,
    request: Request,
    user_id: str,
    pin: str = "",
    trusted_proxy_ips: tuple[str, ...],
    detail: str = "已开启家长门禁，请先验证家长 PIN",
) -> None:
    """Enforce rate-limited Parent PIN check only when console_lock_enabled is active."""
    if parent_settings is None:
        return
    if not parent_settings.get_status(user_id).console_lock_enabled:
        return
    effective_pin = (pin or request.headers.get("x-parent-pin", "")).strip()
    ip = check_pin_rate_limit(pin_limiter, request, user_id, trusted_proxy_ips)
    if not effective_pin or not parent_settings.verify_pin(user_id, effective_pin):
        pin_limiter.record_failure(ip, f"pin:{user_id}")
        raise HTTPException(status_code=403, detail=detail)
    pin_limiter.record_success(ip, f"pin:{user_id}")

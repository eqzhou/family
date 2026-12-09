"""Public-deployment family passcode gate with HMAC 90-day cookie and IP rate limiting."""

from __future__ import annotations

import hashlib
import hmac
import threading
import time

COOKIE_NAME = "family_access_token"
COOKIE_MAX_AGE_SECONDS = 90 * 24 * 3600  # 90 days
_MAX_FAILED_ATTEMPTS = 8
_WINDOW_SECONDS = 300.0
_MAX_TRACKED_IPS = 512


class FamilyAccessGate:
    """Protects public /api/* routes from internet bots while keeping kids 90-day login-free."""

    def __init__(self, passcode: str = "") -> None:
        self._passcode = passcode.strip()
        self._failed_by_ip: dict[str, list[float]] = {}
        self._lock = threading.Lock()

    @property
    def enabled(self) -> bool:
        return bool(self._passcode)

    def _signature(self, expires: str) -> str:
        return hmac.new(
            self._passcode.encode(), f"family-access-v2:{expires}".encode(), hashlib.sha256
        ).hexdigest()

    def expected_cookie_token(self) -> str:
        if not self._passcode:
            return ""
        expires = str(int(time.time()) + COOKIE_MAX_AGE_SECONDS)
        return f"{expires}.{self._signature(expires)}"

    def is_cookie_valid(self, token: str | None) -> bool:
        if not self.enabled:
            return True
        if not token:
            return False
        expires, _, signature = token.partition(".")
        if not (len(expires) <= 12 and expires.isascii() and expires.isdigit()):
            return False
        return int(expires) > time.time() and hmac.compare_digest(
            signature.encode(), self._signature(expires).encode()
        )

    def _prune_locked(self, ts: float) -> None:
        if len(self._failed_by_ip) < _MAX_TRACKED_IPS:
            return
        stale_ips = [
            ip
            for ip, stamps in self._failed_by_ip.items()
            if not any(ts - t < _WINDOW_SECONDS for t in stamps)
        ]
        for ip in stale_ips:
            self._failed_by_ip.pop(ip, None)

    def is_rate_limited(self, client_ip: str, now: float | None = None) -> bool:
        ts = now if now is not None else time.monotonic()
        with self._lock:
            recent = [t for t in self._failed_by_ip.get(client_ip, []) if ts - t < _WINDOW_SECONDS]
            if recent:
                self._failed_by_ip[client_ip] = recent
            else:
                self._failed_by_ip.pop(client_ip, None)
            return len(recent) >= _MAX_FAILED_ATTEMPTS

    def verify_passcode(self, candidate: str, client_ip: str, now: float | None = None) -> bool:
        if not self.enabled:
            return True
        ts = now if now is not None else time.monotonic()
        with self._lock:
            self._prune_locked(ts)
            recent = [t for t in self._failed_by_ip.get(client_ip, []) if ts - t < _WINDOW_SECONDS]
            if len(recent) >= _MAX_FAILED_ATTEMPTS:
                self._failed_by_ip[client_ip] = recent
                return False
            matched = hmac.compare_digest(candidate.strip().encode(), self._passcode.encode())
            if matched:
                self._failed_by_ip.pop(client_ip, None)
                return True
            recent.append(ts)
            self._failed_by_ip[client_ip] = recent
            return False

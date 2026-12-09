"""Public-deployment family passcode gate with HMAC 90-day cookie and IP rate limiting."""

from __future__ import annotations

import hashlib
import hmac
import time
from collections import defaultdict

COOKIE_NAME = "family_access_token"
COOKIE_MAX_AGE_SECONDS = 90 * 24 * 3600  # 90 days
_MAX_FAILED_ATTEMPTS = 8
_WINDOW_SECONDS = 300.0


class FamilyAccessGate:
    """Protects public /api/* routes from internet bots while keeping kids 90-day login-free."""

    def __init__(self, passcode: str = "") -> None:
        self._passcode = passcode.strip()
        self._failed_by_ip: dict[str, list[float]] = defaultdict(list)

    @property
    def enabled(self) -> bool:
        return bool(self._passcode)

    def expected_cookie_token(self) -> str:
        if not self._passcode:
            return ""
        return hmac.new(
            key=self._passcode.encode("utf-8"),
            msg=b"family-ai-learning-v1",
            digestmod=hashlib.sha256,
        ).hexdigest()

    def is_cookie_valid(self, token: str | None) -> bool:
        if not self.enabled:
            return True
        if not token:
            return False
        return hmac.compare_digest(token.strip(), self.expected_cookie_token())

    def is_rate_limited(self, client_ip: str, now: float | None = None) -> bool:
        ts = now if now is not None else time.monotonic()
        recent = [t for t in self._failed_by_ip[client_ip] if ts - t < _WINDOW_SECONDS]
        self._failed_by_ip[client_ip] = recent
        return len(recent) >= _MAX_FAILED_ATTEMPTS

    def verify_passcode(self, candidate: str, client_ip: str, now: float | None = None) -> bool:
        if not self.enabled:
            return True
        ts = now if now is not None else time.monotonic()
        if self.is_rate_limited(client_ip, now=ts):
            return False
        matched = hmac.compare_digest(candidate.strip(), self._passcode)
        if matched:
            self._failed_by_ip.pop(client_ip, None)
            return True
        self._failed_by_ip[client_ip].append(ts)
        return False

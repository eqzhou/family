"""SQLite-backed sliding-window dual-dimension rate limiter that survives restarts."""

from __future__ import annotations

import math
import time
from pathlib import Path

from qinzi_hub.repository.sqlite_conn import ensure_schema_initialized, open_sqlite_connection
from qinzi_hub.safety.session_auth import DualDimensionRateLimiter


class SQLiteDualDimensionRateLimiter(DualDimensionRateLimiter):
    """Persistent IP + username/account sliding-window rate limiter backed by SQLite."""

    def __init__(
        self,
        db_path: Path,
        *,
        scope: str = "auth",
        ip_max_attempts: int = 12,
        username_max_attempts: int = 8,
        window_seconds: float = 300.0,
    ) -> None:
        super().__init__(
            ip_max_attempts=ip_max_attempts,
            username_max_attempts=username_max_attempts,
            window_seconds=window_seconds,
        )
        self._db_path = db_path
        clean_scope = scope.strip().rstrip(":") or "default"
        self._scope = clean_scope
        ensure_schema_initialized(self._db_path)

    def _ip_bucket(self, client_ip: str) -> str:
        ip_key = (client_ip or "unknown").strip() or "unknown"
        return f"{self._scope}:ip:{ip_key}"

    def _user_bucket(self, username: str) -> str:
        user_key = username.strip().lower()
        return f"{self._scope}:user:{user_key}" if user_key else ""

    def _retry_for_timestamps(self, stamps: list[float], limit: int, ts: float) -> int:
        if len(stamps) < limit:
            return 0
        oldest = min(stamps)
        return max(1, math.ceil(self._window - (ts - oldest)))

    def check(
        self,
        client_ip: str,
        username: str = "",
        *,
        now: float | None = None,
    ) -> tuple[bool, int]:
        """Return ``(allowed, retry_after_seconds)`` across both IP and user dimensions."""
        ts = now if now is not None else time.time()
        cutoff = ts - self._window
        ip_bucket = self._ip_bucket(client_ip)
        user_bucket = self._user_bucket(username)

        with open_sqlite_connection(self._db_path) as conn:
            ip_rows = conn.execute(
                "SELECT attempted_at FROM rate_limit_attempts WHERE bucket_key = ? AND attempted_at > ?",
                (ip_bucket, cutoff),
            ).fetchall()
            ip_stamps = [float(r[0]) for r in ip_rows]
            retry_ip = self._retry_for_timestamps(ip_stamps, self._ip_max, ts)

            retry_user = 0
            if user_bucket:
                user_rows = conn.execute(
                    "SELECT attempted_at FROM rate_limit_attempts WHERE bucket_key = ? AND attempted_at > ?",
                    (user_bucket, cutoff),
                ).fetchall()
                user_stamps = [float(r[0]) for r in user_rows]
                retry_user = self._retry_for_timestamps(user_stamps, self._user_max, ts)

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
        """Atomically prune expired attempts and record a new failure in SQLite."""
        ts = now if now is not None else time.time()
        cutoff = ts - self._window
        stale_cutoff = ts - max(self._window, 3600.0)
        ip_bucket = self._ip_bucket(client_ip)
        user_bucket = self._user_bucket(username)

        with open_sqlite_connection(self._db_path) as conn:
            conn.execute("BEGIN IMMEDIATE")
            conn.execute(
                "DELETE FROM rate_limit_attempts WHERE attempted_at <= ?",
                (stale_cutoff,),
            )
            conn.execute(
                "DELETE FROM rate_limit_attempts WHERE bucket_key = ? AND attempted_at <= ?",
                (ip_bucket, cutoff),
            )
            conn.execute(
                "INSERT INTO rate_limit_attempts (bucket_key, attempted_at) VALUES (?, ?)",
                (ip_bucket, ts),
            )
            if user_bucket:
                conn.execute(
                    "DELETE FROM rate_limit_attempts WHERE bucket_key = ? AND attempted_at <= ?",
                    (user_bucket, cutoff),
                )
                conn.execute(
                    "INSERT INTO rate_limit_attempts (bucket_key, attempted_at) VALUES (?, ?)",
                    (user_bucket, ts),
                )

    def record_success(self, client_ip: str, username: str = "") -> None:
        """Clear user bucket on success while preserving IP spray protection."""
        del client_ip
        user_bucket = self._user_bucket(username)
        if not user_bucket:
            return
        with open_sqlite_connection(self._db_path) as conn:
            conn.execute("BEGIN IMMEDIATE")
            conn.execute(
                "DELETE FROM rate_limit_attempts WHERE bucket_key = ?",
                (user_bucket,),
            )

"""Daily tenant AI accounting, with atomic preflight reservation for concurrent calls."""

from __future__ import annotations

import math
import sqlite3
from datetime import date
from pathlib import Path

from qinzi_hub.domain.auth import QuotaCheckResult, QuotaKind, UserDailyQuota, UserQuotaPolicy
from qinzi_hub.repository.schema import initialize_database
from qinzi_hub.repository.sqlite_conn import open_sqlite_connection
from qinzi_hub.safety.quota import QuotaExceededError, build_user_quota_view, evaluate_user_quota
from qinzi_hub.safety.session_auth import format_utc_iso, utc_now


class AiUsageRepository:
    def __init__(self, db_path: Path) -> None:
        self._db_path = db_path
        db_path.parent.mkdir(parents=True, exist_ok=True)
        with open_sqlite_connection(db_path) as conn:
            initialize_database(conn)

    @staticmethod
    def _read(conn: sqlite3.Connection, user_id: str, target: str) -> UserDailyQuota:
        row = conn.execute(
            "SELECT * FROM ai_usage_daily WHERE user_id = ? AND usage_date = ?", (user_id, target)
        ).fetchone()
        return (
            UserDailyQuota(**dict(row))
            if row
            else UserDailyQuota(user_id=user_id, usage_date=target)
        )

    def get_daily_usage(
        self, user_id: str, *, policy: UserQuotaPolicy, on_date: date | None = None
    ) -> UserDailyQuota:
        with open_sqlite_connection(self._db_path) as conn:
            return build_user_quota_view(
                self._read(conn, user_id, (on_date or date.today()).isoformat()), policy
            )

    def check_quota(
        self,
        user_id: str,
        *,
        policy: UserQuotaPolicy,
        kind: QuotaKind = "llm",
        increment_calls: int = 1,
        increment_images: int = 0,
        estimated_cost_usd: float = 0.0,
        on_date: date | None = None,
    ) -> QuotaCheckResult:
        return evaluate_user_quota(
            self.get_daily_usage(user_id, policy=policy, on_date=on_date),
            policy,
            kind=kind,
            increment_calls=increment_calls,
            increment_images=increment_images,
            estimated_cost_usd=estimated_cost_usd,
        )

    @staticmethod
    def _write(
        conn: sqlite3.Connection,
        user_id: str,
        target: str,
        kind: QuotaKind,
        calls: int,
        images: int,
        cost: float,
    ) -> None:
        if calls < 0 or images < 0 or cost < 0 or not math.isfinite(cost):
            raise ValueError("AI 用量必须为非负有限值")
        conn.execute(
            """INSERT INTO ai_usage_daily
            (user_id, usage_date, ai_calls, image_calls, tts_calls, stt_calls, estimated_cost_usd, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(user_id, usage_date) DO UPDATE SET
            ai_calls = ai_calls + excluded.ai_calls, image_calls = image_calls + excluded.image_calls,
            tts_calls = tts_calls + excluded.tts_calls, stt_calls = stt_calls + excluded.stt_calls,
            estimated_cost_usd = estimated_cost_usd + excluded.estimated_cost_usd,
            updated_at = excluded.updated_at""",
            (
                user_id,
                target,
                calls,
                images,
                calls if kind == "tts" else 0,
                calls if kind == "stt" else 0,
                cost,
                format_utc_iso(utc_now()),
            ),
        )

    def record_usage(
        self,
        user_id: str,
        *,
        kind: QuotaKind,
        calls: int = 1,
        images: int = 0,
        estimated_cost_usd: float = 0.0,
        on_date: date | None = None,
    ) -> UserDailyQuota:
        target = (on_date or date.today()).isoformat()
        with open_sqlite_connection(self._db_path) as conn:
            self._write(conn, user_id, target, kind, calls, images, estimated_cost_usd)
            return self._read(conn, user_id, target)

    def reserve(
        self,
        user_id: str,
        *,
        policy: UserQuotaPolicy,
        kind: QuotaKind,
        estimated_cost_usd: float = 0.0,
    ) -> date:
        """Reserve a remote invocation atomically so parallel image workers cannot overspend."""
        target = date.today().isoformat()
        with open_sqlite_connection(self._db_path) as conn:
            conn.execute("BEGIN IMMEDIATE")
            result = evaluate_user_quota(
                self._read(conn, user_id, target),
                policy,
                kind=kind,
                estimated_cost_usd=estimated_cost_usd,
            )
            if not result.allowed:
                raise QuotaExceededError(result)
            self._write(conn, user_id, target, kind, 1, int(kind == "image"), estimated_cost_usd)
            return date.fromisoformat(target)

    def settle(
        self,
        user_id: str,
        *,
        kind: QuotaKind,
        reserved_cost: float,
        actual_cost: float,
        on_date: date,
        release_call: bool = False,
    ) -> None:
        if not math.isfinite(actual_cost) or actual_cost < 0:
            raise ValueError("AI 费用必须为非负有限值")
        with open_sqlite_connection(self._db_path) as conn:
            conn.execute("BEGIN IMMEDIATE")
            conn.execute(
                """UPDATE ai_usage_daily SET
                estimated_cost_usd = MAX(0, estimated_cost_usd + ?),
                ai_calls = MAX(0, ai_calls - ?),
                image_calls = MAX(0, image_calls - ?),
                tts_calls = MAX(0, tts_calls - ?),
                stt_calls = MAX(0, stt_calls - ?)
                WHERE user_id = ? AND usage_date = ?""",
                (
                    actual_cost - reserved_cost,
                    int(release_call),
                    int(release_call and kind == "image"),
                    int(release_call and kind == "tts"),
                    int(release_call and kind == "stt"),
                    user_id,
                    on_date.isoformat(),
                ),
            )

    def refund_failed_image(
        self,
        user_id: str,
        *,
        estimated_cost_usd: float = 0.0,
        on_date: date | None = None,
    ) -> None:
        """Release unsuccessful image/cost reservations; retain the attempted AI call."""
        with open_sqlite_connection(self._db_path) as conn:
            conn.execute(
                """UPDATE ai_usage_daily SET image_calls = MAX(0, image_calls - 1), estimated_cost_usd = MAX(0, estimated_cost_usd - ?)
                WHERE user_id = ? AND usage_date = ?""",
                (
                    estimated_cost_usd,
                    user_id,
                    (on_date or date.today()).isoformat(),
                ),
            )

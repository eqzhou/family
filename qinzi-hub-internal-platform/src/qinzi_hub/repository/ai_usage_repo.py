"""Daily tenant AI accounting, with atomic preflight reservation for concurrent calls."""

from __future__ import annotations

import math
import sqlite3
from datetime import date
from pathlib import Path

from qinzi_hub.domain.auth import QuotaCheckResult, QuotaKind, UserDailyQuota, UserQuotaPolicy
from qinzi_hub.repository.schema import initialize_database
from qinzi_hub.repository.sqlite_conn import open_sqlite_connection
from qinzi_hub.safety.quota import (
    QUOTA_OVERRIDE_SETTING_KEY,
    QuotaExceededError,
    build_user_quota_view,
    evaluate_user_quota,
    parse_quota_override_json,
    validate_quota_policy,
)
from qinzi_hub.safety.session_auth import format_utc_iso, utc_now
from qinzi_hub.time_utils import app_today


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

    @staticmethod
    def _read_override(conn: sqlite3.Connection, user_id: str) -> UserQuotaPolicy | None:
        row = conn.execute(
            "SELECT value FROM user_settings WHERE user_id = ? AND key = ?",
            (user_id, QUOTA_OVERRIDE_SETTING_KEY),
        ).fetchone()
        return parse_quota_override_json(str(row["value"])) if row else None

    def get_daily_usage(
        self, user_id: str, *, policy: UserQuotaPolicy, on_date: date | None = None
    ) -> UserDailyQuota:
        with open_sqlite_connection(self._db_path) as conn:
            return build_user_quota_view(
                self._read(conn, user_id, (on_date or app_today()).isoformat()), policy
            )

    def get_effective_quota_snapshot(
        self,
        user_id: str,
        *,
        default_policy: UserQuotaPolicy,
        on_date: date | None = None,
    ) -> tuple[UserDailyQuota, UserQuotaPolicy | None]:
        """Read daily usage and per-user override in a single SQLite connection."""
        target = (on_date or app_today()).isoformat()
        with open_sqlite_connection(self._db_path) as conn:
            override = self._read_override(conn, user_id)
            effective = override if override is not None else default_policy
            return build_user_quota_view(self._read(conn, user_id, target), effective), override

    def get_effective_daily_usage(
        self,
        user_id: str,
        *,
        default_policy: UserQuotaPolicy,
        on_date: date | None = None,
    ) -> UserDailyQuota:
        snapshot, _ = self.get_effective_quota_snapshot(
            user_id, default_policy=default_policy, on_date=on_date
        )
        return snapshot

    def check_quota(
        self,
        user_id: str,
        *,
        policy: UserQuotaPolicy | None = None,
        default_policy: UserQuotaPolicy | None = None,
        kind: QuotaKind = "llm",
        increment_calls: int = 1,
        increment_images: int = 0,
        estimated_cost_usd: float = 0.0,
        on_date: date | None = None,
    ) -> QuotaCheckResult:
        if policy is not None:
            usage = self.get_daily_usage(user_id, policy=policy, on_date=on_date)
            effective = policy
        elif default_policy is not None:
            usage, override = self.get_effective_quota_snapshot(
                user_id, default_policy=default_policy, on_date=on_date
            )
            effective = override if override is not None else default_policy
        else:
            raise ValueError("必须提供 policy 或 default_policy")
        return evaluate_user_quota(
            usage,
            effective,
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
        target = (on_date or app_today()).isoformat()
        with open_sqlite_connection(self._db_path) as conn:
            self._write(conn, user_id, target, kind, calls, images, estimated_cost_usd)
            return self._read(conn, user_id, target)

    def reserve(
        self,
        user_id: str,
        *,
        policy: UserQuotaPolicy | None = None,
        default_policy: UserQuotaPolicy | None = None,
        kind: QuotaKind,
        estimated_cost_usd: float = 0.0,
    ) -> date:
        """Reserve a remote invocation atomically (resolving quota override in the same txn)."""
        if policy is None and default_policy is None:
            raise ValueError("必须提供 policy 或 default_policy")
        target = app_today().isoformat()
        with open_sqlite_connection(self._db_path) as conn:
            conn.execute("BEGIN IMMEDIATE")
            effective = policy
            if effective is None:
                assert default_policy is not None
                override = self._read_override(conn, user_id)
                effective = override if override is not None else default_policy
            result = evaluate_user_quota(
                self._read(conn, user_id, target),
                effective,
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
                    (on_date or app_today()).isoformat(),
                ),
            )

    def get_user_quota_override(self, user_id: str) -> UserQuotaPolicy | None:
        """Read a user's per-account AI quota override from user_settings, if set."""
        with open_sqlite_connection(self._db_path) as conn:
            return self._read_override(conn, user_id)

    def set_user_quota_override(
        self, user_id: str, policy: UserQuotaPolicy | None
    ) -> UserQuotaPolicy | None:
        """Persist a validated per-user quota override, or delete it when policy is None."""
        with open_sqlite_connection(self._db_path) as conn:
            if policy is None:
                conn.execute(
                    "DELETE FROM user_settings WHERE user_id = ? AND key = ?",
                    (user_id, QUOTA_OVERRIDE_SETTING_KEY),
                )
                return None
            validated = validate_quota_policy(policy)
            conn.execute(
                """INSERT INTO user_settings (user_id, key, value, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(user_id, key) DO UPDATE SET
                    value = excluded.value,
                    updated_at = excluded.updated_at""",
                (
                    user_id,
                    QUOTA_OVERRIDE_SETTING_KEY,
                    validated.model_dump_json(),
                    format_utc_iso(utc_now()),
                ),
            )
            return validated

    def list_user_quota_overrides(self) -> dict[str, UserQuotaPolicy]:
        """Return all valid per-user quota overrides keyed by user_id."""
        with open_sqlite_connection(self._db_path) as conn:
            rows = conn.execute(
                "SELECT user_id, value FROM user_settings WHERE key = ?",
                (QUOTA_OVERRIDE_SETTING_KEY,),
            ).fetchall()
        overrides: dict[str, UserQuotaPolicy] = {}
        for row in rows:
            parsed = parse_quota_override_json(str(row["value"]))
            if parsed is not None:
                overrides[str(row["user_id"])] = parsed
        return overrides

    def resolve_user_quota_policy(
        self, user_id: str, *, default_policy: UserQuotaPolicy
    ) -> UserQuotaPolicy:
        """Return user's override policy when configured, otherwise default_policy."""
        override = self.get_user_quota_override(user_id)
        return override if override is not None else default_policy

    def list_daily_usage_all(
        self,
        *,
        default_policy: UserQuotaPolicy,
        on_date: date | None = None,
    ) -> dict[str, UserDailyQuota]:
        """Return effective daily quota snapshots for every user (merging per-user overrides)."""
        target = (on_date or app_today()).isoformat()
        with open_sqlite_connection(self._db_path) as conn:
            user_rows = conn.execute("SELECT id FROM users").fetchall()
            usage_rows = conn.execute(
                "SELECT * FROM ai_usage_daily WHERE usage_date = ?", (target,)
            ).fetchall()
            override_rows = conn.execute(
                "SELECT user_id, value FROM user_settings WHERE key = ?",
                (QUOTA_OVERRIDE_SETTING_KEY,),
            ).fetchall()

        overrides: dict[str, UserQuotaPolicy] = {}
        for row in override_rows:
            parsed = parse_quota_override_json(str(row["value"]))
            if parsed is not None:
                overrides[str(row["user_id"])] = parsed

        usage_by_user: dict[str, UserDailyQuota] = {
            str(row["user_id"]): UserDailyQuota(**dict(row)) for row in usage_rows
        }
        all_user_ids = (
            {str(row["id"]) for row in user_rows} | set(usage_by_user) | set(overrides)
        )

        result: dict[str, UserDailyQuota] = {}
        for uid in sorted(all_user_ids):
            raw_usage = usage_by_user.get(uid) or UserDailyQuota(user_id=uid, usage_date=target)
            effective_policy = overrides.get(uid, default_policy)
            result[uid] = build_user_quota_view(raw_usage, effective_policy)
        return result

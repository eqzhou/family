"""Tenant-scoped SQLite repository for Star Jar events, summaries, and starter backfill."""

from __future__ import annotations

import sqlite3
import uuid
from contextlib import AbstractContextManager
from pathlib import Path

from qinzi_hub.domain.stars import (
    ChildStarSummary,
    StarAwardResult,
    StarEvent,
    StarWish,
    build_star_summary,
    compute_capped_delta,
    compute_starter_backfill_stars,
)
from qinzi_hub.repository.schema import initialize_database
from qinzi_hub.repository.sqlite_conn import enable_sqlite_wal, open_sqlite_connection
from qinzi_hub.repository.star_wishes_store import (
    InsufficientStarsError as InsufficientStarsError,
)
from qinzi_hub.repository.star_wishes_store import (
    StarWishesStore,
    ensure_default_wishes,
    has_any_wishes,
    row_to_wish,
)
from qinzi_hub.time_utils import app_now, app_today


class StarsRepository:
    """Tenant-isolated persistence for append-only star ledger and family wishes."""

    def __init__(self, db_path: Path) -> None:
        self._db_path = db_path
        self._db_path.parent.mkdir(parents=True, exist_ok=True)
        enable_sqlite_wal(self._db_path)
        with self._connect() as conn:
            initialize_database(conn)
        self._wishes = StarWishesStore(
            self._connect, self._require_child, self._build_summary_in_conn
        )

    def _connect(self) -> AbstractContextManager[sqlite3.Connection]:
        return open_sqlite_connection(self._db_path)

    @staticmethod
    def _require_child(conn: sqlite3.Connection, user_id: str, child_id: str) -> None:
        if not conn.execute(
            "SELECT 1 FROM children WHERE user_id = ? AND id = ?", (user_id, child_id)
        ).fetchone():
            raise KeyError("未找到孩子档案")

    @staticmethod
    def _row_to_event(row: sqlite3.Row) -> StarEvent:
        return StarEvent(
            id=str(row["id"]),
            child_id=str(row["child_id"]),
            delta=int(row["delta"]),
            source=str(row["source"]),
            source_key=row["source_key"],
            reason_zh=str(row["reason_zh"]),
            event_date=str(row["event_date"]),
            created_at=str(row["created_at"]),
        )

    def _build_summary_in_conn(
        self,
        conn: sqlite3.Connection,
        user_id: str,
        child_id: str,
        *,
        recent_limit: int = 8,
    ) -> ChildStarSummary:
        today_str = app_today().isoformat()
        agg = conn.execute(
            """SELECT
                   COALESCE(SUM(CASE WHEN delta > 0 THEN delta ELSE 0 END), 0) AS total_earned,
                   COALESCE(SUM(CASE WHEN delta < 0 THEN -delta ELSE 0 END), 0) AS total_spent,
                   COALESCE(SUM(CASE WHEN delta > 0 AND source != 'starter_backfill'
                                          AND event_date = ? THEN delta ELSE 0 END), 0)
                       AS today_earned
               FROM star_events
               WHERE user_id = ? AND child_id = ?""",
            (today_str, user_id, child_id),
        ).fetchone()
        wish_rows = conn.execute(
            """SELECT * FROM star_wishes
               WHERE user_id = ? AND child_id = ? AND is_active = 1
               ORDER BY cost_stars ASC, created_at ASC""",
            (user_id, child_id),
        ).fetchall()
        event_rows = conn.execute(
            """SELECT * FROM star_events
               WHERE user_id = ? AND child_id = ?
               ORDER BY created_at DESC, rowid DESC
               LIMIT ?""",
            (user_id, child_id, max(1, min(recent_limit, 50))),
        ).fetchall()
        return build_star_summary(
            child_id=child_id,
            total_earned=int(agg["total_earned"]) if agg else 0,
            total_spent=int(agg["total_spent"]) if agg else 0,
            today_earned=int(agg["today_earned"]) if agg else 0,
            wishes=[row_to_wish(r) for r in wish_rows],
            recent_events=[self._row_to_event(r) for r in event_rows],
        )

    def backfill_child_starter_stars(self, user_id: str, child_id: str) -> int:
        """One-time idempotent starter star backfill from historical achievements."""
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            self._require_child(conn, user_id, child_id)
            has_any = conn.execute(
                "SELECT 1 FROM star_events WHERE user_id = ? AND child_id = ? LIMIT 1",
                (user_id, child_id),
            ).fetchone()
            if has_any is not None:
                return 0
            skills = int(
                conn.execute(
                    "SELECT COUNT(*) FROM mastery WHERE user_id = ? AND child_id = ? AND level >= 1",
                    (user_id, child_id),
                ).fetchone()[0]
            )
            books = int(
                conn.execute(
                    "SELECT COUNT(*) FROM storybooks WHERE user_id = ? AND child_id = ?",
                    (user_id, child_id),
                ).fetchone()[0]
            )
            stickers = int(
                conn.execute(
                    "SELECT COUNT(*) FROM stickers WHERE user_id = ? AND child_id = ?",
                    (user_id, child_id),
                ).fetchone()[0]
            )
            starter, reason = compute_starter_backfill_stars(
                mastered_skills=skills, storybook_count=books, sticker_count=stickers
            )
            if starter <= 0:
                return 0
            now_iso = app_now().isoformat(timespec="seconds")
            conn.execute(
                """INSERT OR IGNORE INTO star_events
                   (id, user_id, child_id, delta, source, source_key, reason_zh, event_date, created_at)
                   VALUES (?, ?, ?, ?, 'starter_backfill', 'backfill:v1:starter', ?, ?, ?)""",
                (
                    f"star_{uuid.uuid4().hex[:12]}",
                    user_id,
                    child_id,
                    starter,
                    reason,
                    app_today().isoformat(),
                    now_iso,
                ),
            )
            ensure_default_wishes(conn, user_id, child_id)
            return starter

    def backfill_all_legacy_children(self) -> int:
        """Idempotently grant starter stars to all pre-existing children on app startup."""
        with self._connect() as conn:
            pairs = [
                (str(r["user_id"]), str(r["id"]))
                for r in conn.execute("SELECT user_id, id FROM children").fetchall()
            ]
        total_granted = 0
        for user_id, child_id in pairs:
            try:
                total_granted += self.backfill_child_starter_stars(user_id, child_id)
            except KeyError:
                continue
        return total_granted

    def get_summary(
        self, user_id: str, child_id: str, *, recent_limit: int = 8
    ) -> ChildStarSummary:
        with self._connect() as conn:
            self._require_child(conn, user_id, child_id)
            if has_any_wishes(conn, user_id, child_id):
                conn.execute("BEGIN")
            else:
                conn.execute("BEGIN IMMEDIATE")
                self._require_child(conn, user_id, child_id)
                ensure_default_wishes(conn, user_id, child_id)
            return self._build_summary_in_conn(conn, user_id, child_id, recent_limit=recent_limit)

    def get_summaries_for_children(
        self, user_id: str, child_ids: list[str], *, recent_limit: int = 5
    ) -> dict[str, ChildStarSummary]:
        if not child_ids:
            return {}
        with self._connect() as conn:
            conn.execute("BEGIN")
            missing_wishes: list[str] = []
            for child_id in child_ids:
                self._require_child(conn, user_id, child_id)
                if not has_any_wishes(conn, user_id, child_id):
                    missing_wishes.append(child_id)
            if missing_wishes:
                conn.commit()
                conn.execute("BEGIN IMMEDIATE")
                for child_id in missing_wishes:
                    self._require_child(conn, user_id, child_id)
                    ensure_default_wishes(conn, user_id, child_id)
            return {
                child_id: self._build_summary_in_conn(
                    conn, user_id, child_id, recent_limit=recent_limit
                )
                for child_id in child_ids
            }

    def award_stars_in_conn(
        self,
        conn: sqlite3.Connection,
        user_id: str,
        child_id: str,
        *,
        delta: int,
        source: str,
        reason_zh: str,
        source_key: str | None = None,
        apply_daily_cap: bool = False,
    ) -> StarAwardResult:
        """Award idempotent stars inside a caller-owned write transaction."""
        cleaned_reason = reason_zh.strip()[:120] or "坚持探索奖励"
        cleaned_key = source_key.strip()[:120] if source_key and source_key.strip() else None
        today_str = app_today().isoformat()
        now_iso = app_now().isoformat(timespec="seconds")
        self._require_child(conn, user_id, child_id)
        ensure_default_wishes(conn, user_id, child_id)
        if cleaned_key is not None:
            dup = conn.execute(
                """SELECT 1 FROM star_events
                   WHERE user_id = ? AND child_id = ? AND source_key = ?""",
                (user_id, child_id, cleaned_key),
            ).fetchone()
            if dup is not None:
                return StarAwardResult(
                    awarded=False,
                    delta_applied=0,
                    duplicate=True,
                    summary=self._build_summary_in_conn(conn, user_id, child_id),
                )
        today_source = int(
            conn.execute(
                """SELECT COALESCE(SUM(delta), 0) FROM star_events
                   WHERE user_id = ? AND child_id = ? AND source = ?
                     AND event_date = ? AND delta > 0""",
                (user_id, child_id, source, today_str),
            ).fetchone()[0]
        )
        effective_delta, capped = compute_capped_delta(
            delta,
            source=source,
            today_source_earned=today_source,
            apply_daily_cap=apply_daily_cap,
        )
        if effective_delta <= 0:
            return StarAwardResult(
                awarded=False,
                delta_applied=0,
                capped=capped,
                summary=self._build_summary_in_conn(conn, user_id, child_id),
            )
        conn.execute(
            """INSERT INTO star_events
               (id, user_id, child_id, delta, source, source_key, reason_zh, event_date, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                f"star_{uuid.uuid4().hex[:12]}",
                user_id,
                child_id,
                effective_delta,
                source,
                cleaned_key,
                cleaned_reason,
                today_str,
                now_iso,
            ),
        )
        return StarAwardResult(
            awarded=True,
            delta_applied=effective_delta,
            capped=capped,
            summary=self._build_summary_in_conn(conn, user_id, child_id),
        )

    def award_stars(
        self,
        user_id: str,
        child_id: str,
        *,
        delta: int,
        source: str,
        reason_zh: str,
        source_key: str | None = None,
        apply_daily_cap: bool = False,
    ) -> StarAwardResult:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            return self.award_stars_in_conn(
                conn,
                user_id,
                child_id,
                delta=delta,
                source=source,
                reason_zh=reason_zh,
                source_key=source_key,
                apply_daily_cap=apply_daily_cap,
            )

    def list_events(self, user_id: str, child_id: str, *, limit: int = 30) -> list[StarEvent]:
        with self._connect() as conn:
            self._require_child(conn, user_id, child_id)
            rows = conn.execute(
                """SELECT * FROM star_events
                   WHERE user_id = ? AND child_id = ?
                   ORDER BY created_at DESC, rowid DESC
                   LIMIT ?""",
                (user_id, child_id, max(1, min(limit, 100))),
            ).fetchall()
            return [self._row_to_event(r) for r in rows]

    def list_wishes(self, user_id: str, child_id: str) -> list[StarWish]:
        return self._wishes.list_wishes(user_id, child_id)

    def create_wish(
        self,
        user_id: str,
        child_id: str,
        *,
        title_zh: str,
        cost_stars: int,
        icon_key: str = "star",
    ) -> StarWish:
        return self._wishes.create_wish(
            user_id, child_id, title_zh=title_zh, cost_stars=cost_stars, icon_key=icon_key
        )

    def update_wish(
        self,
        user_id: str,
        child_id: str,
        wish_id: str,
        *,
        title_zh: str | None = None,
        cost_stars: int | None = None,
        icon_key: str | None = None,
    ) -> StarWish:
        return self._wishes.update_wish(
            user_id,
            child_id,
            wish_id,
            title_zh=title_zh,
            cost_stars=cost_stars,
            icon_key=icon_key,
        )

    def delete_wish(self, user_id: str, child_id: str, wish_id: str) -> bool:
        return self._wishes.delete_wish(user_id, child_id, wish_id)

    def redeem_wish(
        self, user_id: str, child_id: str, wish_id: str
    ) -> tuple[StarWish, ChildStarSummary]:
        return self._wishes.redeem_wish(user_id, child_id, wish_id)

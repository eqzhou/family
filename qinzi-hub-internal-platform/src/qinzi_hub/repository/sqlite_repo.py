"""SQLite persistence repository for sibling learner profiles, mastery, timers, and reports."""

from __future__ import annotations

import hmac
import sqlite3
from contextlib import AbstractContextManager
from datetime import date, datetime
from pathlib import Path

from qinzi_hub.domain.models import (
    EarnedSticker,
    LearningAttempt,
    MasteryRecord,
    ParentReport,
    SessionStats,
)
from qinzi_hub.repository.child_profiles import ChildProfiles
from qinzi_hub.repository.learner_port import LearnerRepository as LearnerRepository
from qinzi_hub.repository.schema import initialize_database
from qinzi_hub.repository.sqlite_conn import enable_sqlite_wal, open_sqlite_connection


class SQLiteLearnerRepository(ChildProfiles):
    """Tenant-scoped SQLite repository with WAL concurrency."""

    def __init__(self, db_path: Path, default_pin: str = "1234") -> None:
        self._db_path = db_path
        self._default_pin = default_pin
        self._db_path.parent.mkdir(parents=True, exist_ok=True)
        enable_sqlite_wal(self._db_path)
        with self._connect() as conn:
            initialize_database(conn, default_pin=default_pin)

    def _connect(self) -> AbstractContextManager[sqlite3.Connection]:
        return open_sqlite_connection(self._db_path)

    def list_mastery(
        self, user_id: str, child_id: str, domain: str | None = None
    ) -> list[MasteryRecord]:
        self.get_child(user_id, child_id)
        with self._connect() as conn:
            query = "SELECT * FROM mastery WHERE user_id = ? AND child_id = ?" + (
                " AND domain = ?" if domain else ""
            )
            params = (
                (user_id, child_id, domain)
                if domain
                else (
                    user_id,
                    child_id,
                )
            )
            rows = conn.execute(query, params).fetchall()
            return [
                MasteryRecord(**{**dict(r), "needs_review": bool(r["needs_review"])}) for r in rows
            ]

    def record_word_listen(self, user_id: str, child_id: str, word_id: str) -> MasteryRecord:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            self._require_child(conn, user_id, child_id)
            row = conn.execute(
                """INSERT INTO mastery (user_id, child_id, domain, skill_id, listen_count, last_practiced)
                   VALUES (?, ?, 'english', ?, 1, ?)
                   ON CONFLICT (child_id, domain, skill_id) DO UPDATE SET
                       listen_count = listen_count + 1, last_practiced = excluded.last_practiced
                   WHERE mastery.user_id = excluded.user_id
                   RETURNING *""",
                (user_id, child_id, word_id, datetime.now().isoformat(timespec="seconds")),
            ).fetchone()
            return MasteryRecord(**dict(row))

    def record_attempt(self, user_id: str, attempt: LearningAttempt) -> MasteryRecord:
        now_iso = datetime.now().isoformat(timespec="seconds")
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            self._require_child(conn, user_id, attempt.child_id)
            row = conn.execute(
                "SELECT * FROM mastery WHERE user_id = ? AND child_id = ? AND domain = ? AND skill_id = ?",
                (user_id, attempt.child_id, attempt.domain, attempt.skill_id),
            ).fetchone()
            level = row["level"] if row else 0
            streak = row["streak"] if row else 0
            wrong_streak = row["wrong_streak"] if row else 0
            total = (row["total_attempts"] if row else 0) + 1
            correct_cnt = (row["correct_attempts"] if row else 0) + int(attempt.correct)
            needs_review = bool(row["needs_review"]) if row else False

            if attempt.correct:
                wrong_streak = 0
                if attempt.attempt_number == 1:
                    streak += 1
                    needs_review = False
                    if streak >= 3 and level < 3:
                        level += 1
                        streak = 0
            else:
                streak = 0
                wrong_streak += 1
                if wrong_streak >= 2:
                    needs_review = True
                    level = max(0, level - 1)

            saved = conn.execute(
                """
                INSERT INTO mastery
                (user_id, child_id, domain, skill_id, level, streak, wrong_streak,
                 total_attempts, correct_attempts, needs_review, last_practiced)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(child_id, domain, skill_id) DO UPDATE SET
                    level = excluded.level, streak = excluded.streak,
                    wrong_streak = excluded.wrong_streak, total_attempts = excluded.total_attempts,
                    correct_attempts = excluded.correct_attempts,
                    needs_review = excluded.needs_review, last_practiced = excluded.last_practiced
                WHERE mastery.user_id = excluded.user_id
                RETURNING *
                """,
                (
                    user_id,
                    attempt.child_id,
                    attempt.domain,
                    attempt.skill_id,
                    level,
                    streak,
                    wrong_streak,
                    total,
                    correct_cnt,
                    int(needs_review),
                    now_iso,
                ),
            ).fetchone()
            return MasteryRecord(**dict(saved))

    def get_session_stats(
        self, user_id: str, child_id: str, on_date: date | None = None
    ) -> SessionStats:
        self.get_child(user_id, child_id)
        target = (on_date or date.today()).isoformat()
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM daily_sessions WHERE user_id = ? AND child_id = ? AND session_date = ?",
                (user_id, child_id, target),
            ).fetchone()
            if row is None:
                return SessionStats(child_id=child_id, session_date=date.fromisoformat(target))
            return SessionStats(
                child_id=child_id,
                session_date=date.fromisoformat(target),
                elapsed_seconds=row["elapsed_seconds"],
                bonus_seconds=row["bonus_seconds"],
                completed_missions=row["completed_missions"],
            )

    def add_elapsed_seconds(
        self, user_id: str, child_id: str, delta_seconds: int, on_date: date | None = None
    ) -> SessionStats:
        target = (on_date or date.today()).isoformat()
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            self._require_child(conn, user_id, child_id)
            conn.execute(
                """
                INSERT INTO daily_sessions (user_id, child_id, session_date, elapsed_seconds)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(child_id, session_date) DO UPDATE SET
                    elapsed_seconds = daily_sessions.elapsed_seconds + excluded.elapsed_seconds
                    WHERE daily_sessions.user_id = excluded.user_id
                """,
                (user_id, child_id, target, max(0, min(delta_seconds, 1800))),
            )
        return self.get_session_stats(user_id, child_id, on_date=date.fromisoformat(target))

    def increment_completed_missions(
        self, user_id: str, child_id: str, on_date: date | None = None
    ) -> SessionStats:
        target = (on_date or date.today()).isoformat()
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            self._require_child(conn, user_id, child_id)
            conn.execute(
                """
                INSERT INTO daily_sessions (user_id, child_id, session_date, completed_missions)
                VALUES (?, ?, ?, 1)
                ON CONFLICT(child_id, session_date) DO UPDATE SET
                    completed_missions = daily_sessions.completed_missions + 1 WHERE daily_sessions.user_id = excluded.user_id
                """,
                (user_id, child_id, target),
            )
        return self.get_session_stats(user_id, child_id, on_date=date.fromisoformat(target))

    def grant_bonus_seconds(
        self,
        user_id: str,
        child_id: str,
        *,
        pin: str,
        bonus_seconds: int = 300,
        on_date: date | None = None,
    ) -> bool:
        target = (on_date or date.today()).isoformat()
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            self._require_child(conn, user_id, child_id)
            pin_row = conn.execute(
                "SELECT value FROM user_settings WHERE user_id = ? AND key = 'parent_pin'",
                (user_id,),
            ).fetchone()
            saved_pin = str(pin_row["value"]) if pin_row is not None else self._default_pin
            if not saved_pin or not hmac.compare_digest(pin.strip().encode(), saved_pin.encode()):
                return False
            conn.execute(
                """
                INSERT INTO daily_sessions (user_id, child_id, session_date, bonus_seconds)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(child_id, session_date) DO UPDATE SET
                    bonus_seconds = daily_sessions.bonus_seconds + excluded.bonus_seconds
                    WHERE daily_sessions.user_id = excluded.user_id
                """,
                (user_id, child_id, target, max(60, bonus_seconds)),
            )
            return True

    def save_sticker(self, user_id: str, sticker: EarnedSticker) -> None:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            self._require_child(conn, user_id, sticker.child_id)
            conn.execute(
                """
                INSERT INTO stickers
                (user_id, id, child_id, english_phrase, icon_key, color_hex, quantity,
                 image_url, sketch_url, model_used, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    english_phrase=excluded.english_phrase, icon_key=excluded.icon_key,
                    color_hex=excluded.color_hex, quantity=excluded.quantity,
                    image_url=excluded.image_url, sketch_url=excluded.sketch_url,
                    model_used=excluded.model_used, created_at=excluded.created_at
                WHERE stickers.user_id = excluded.user_id AND stickers.child_id = excluded.child_id
                """,
                (
                    user_id,
                    sticker.id,
                    sticker.child_id,
                    sticker.english_phrase,
                    sticker.icon_key,
                    sticker.color_hex,
                    sticker.quantity,
                    sticker.image_url,
                    sticker.sketch_url,
                    sticker.model_used,
                    sticker.created_at,
                ),
            )

    def list_stickers(self, user_id: str, child_id: str) -> list[EarnedSticker]:
        self.get_child(user_id, child_id)
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM stickers WHERE user_id = ? AND child_id = ? ORDER BY created_at DESC LIMIT 30",
                (
                    user_id,
                    child_id,
                ),
            ).fetchall()
            return [EarnedSticker(**dict(r)) for r in rows]

    def delete_sticker(self, user_id: str, child_id: str, sticker_id: str) -> EarnedSticker | None:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            self._require_child(conn, user_id, child_id)
            row = conn.execute(
                "DELETE FROM stickers WHERE user_id = ? AND child_id = ? AND id = ? RETURNING *",
                (user_id, child_id, sticker_id),
            ).fetchone()
            return EarnedSticker(**dict(row)) if row else None

    def save_report(
        self, user_id: str, report: ParentReport, *, complete_mission: bool = False
    ) -> None:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            self._require_child(conn, user_id, report.child_id)
            conn.execute(
                """
                INSERT INTO parent_reports (user_id, child_id, report_date, payload_json)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(child_id, report_date) DO UPDATE SET payload_json=excluded.payload_json
                WHERE parent_reports.user_id = excluded.user_id
                """,
                (user_id, report.child_id, report.report_date, report.model_dump_json()),
            )

            if complete_mission:
                conn.execute(
                    """INSERT INTO daily_sessions (user_id, child_id, session_date, completed_missions)
                       VALUES (?, ?, ?, 1) ON CONFLICT(child_id, session_date) DO UPDATE
                       SET completed_missions = completed_missions + 1 WHERE daily_sessions.user_id = excluded.user_id""",
                    (user_id, report.child_id, report.report_date),
                )

    def get_latest_report(self, user_id: str, child_id: str) -> ParentReport | None:
        self.get_child(user_id, child_id)
        with self._connect() as conn:
            row = conn.execute(
                "SELECT payload_json FROM parent_reports WHERE user_id = ? AND child_id = ? ORDER BY report_date DESC LIMIT 1",
                (
                    user_id,
                    child_id,
                ),
            ).fetchone()
            return ParentReport.model_validate_json(row["payload_json"]) if row else None

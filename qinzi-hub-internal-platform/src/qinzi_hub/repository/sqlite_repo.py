"""SQLite persistence repository for sibling learner profiles, mastery, timers, and reports."""

from __future__ import annotations

import hmac
import json
import sqlite3
from datetime import date, datetime
from pathlib import Path
from typing import Protocol

from qinzi_hub.domain.models import (
    AgeInteractionMode,
    ChildProfile,
    EarnedSticker,
    LearningAttempt,
    MasteryRecord,
    ParentReport,
    SessionStats,
)
from qinzi_hub.repository.schema import initialize_database
from qinzi_hub.repository.sqlite_conn import enable_sqlite_wal, open_sqlite_connection


class LearnerRepository(Protocol):
    """Persistence port for learner profiles and daily learning records."""

    def list_children(self) -> list[ChildProfile]: ...
    def get_child(self, child_id: str) -> ChildProfile: ...
    def update_child_preferences(
        self,
        child_id: str,
        *,
        display_name: str | None = None,
        mode: AgeInteractionMode | None = None,
        interests: list[str] | None = None,
        daily_limit_seconds: int | None = None,
        math_stage: str | None = None,
        english_stage: str | None = None,
    ) -> ChildProfile: ...
    def list_mastery(self, child_id: str, domain: str | None = None) -> list[MasteryRecord]: ...
    def record_word_listen(self, child_id: str, word_id: str) -> MasteryRecord: ...
    def record_attempt(self, attempt: LearningAttempt) -> MasteryRecord: ...
    def get_session_stats(self, child_id: str, on_date: date | None = None) -> SessionStats: ...
    def add_elapsed_seconds(
        self, child_id: str, delta_seconds: int, on_date: date | None = None
    ) -> SessionStats: ...
    def increment_completed_missions(
        self, child_id: str, on_date: date | None = None
    ) -> SessionStats: ...
    def grant_bonus_seconds(
        self, child_id: str, *, pin: str, bonus_seconds: int = 300, on_date: date | None = None
    ) -> bool: ...
    def save_sticker(self, sticker: EarnedSticker) -> None: ...
    def list_stickers(self, child_id: str) -> list[EarnedSticker]: ...
    def delete_sticker(self, child_id: str, sticker_id: str) -> EarnedSticker | None: ...
    def save_report(self, report: ParentReport, *, complete_mission: bool = False) -> None: ...
    def get_latest_report(self, child_id: str) -> ParentReport | None: ...


class SQLiteLearnerRepository:
    """Local SQLite repository with WAL concurrency and zero-config sibling seeding."""

    def __init__(self, db_path: Path, default_pin: str = "1234") -> None:
        self._db_path = db_path
        self._db_path.parent.mkdir(parents=True, exist_ok=True)
        enable_sqlite_wal(self._db_path)
        with self._connect() as conn:
            initialize_database(conn, default_pin=default_pin)

    def _connect(self):
        return open_sqlite_connection(self._db_path)

    @staticmethod
    def _row_to_child(row: sqlite3.Row) -> ChildProfile:
        return ChildProfile(
            id=row["id"],
            display_name=row["display_name"],
            age_years=row["age_years"],
            mode=row["mode"],
            avatar_emoji=row["avatar_emoji"],
            interests=json.loads(row["interests_json"]),
            math_stage=row["math_stage"],
            english_stage=row["english_stage"],
            daily_limit_seconds=row["daily_limit_seconds"],
        )

    def list_children(self) -> list[ChildProfile]:
        with self._connect() as conn:
            rows = conn.execute("SELECT * FROM children ORDER BY age_years DESC").fetchall()
            return [self._row_to_child(r) for r in rows]

    def get_child(self, child_id: str) -> ChildProfile:
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM children WHERE id = ?", (child_id,)).fetchone()
            if row is None:
                raise KeyError(f"Unknown child_id: {child_id}")
            return self._row_to_child(row)

    def update_child_preferences(
        self,
        child_id: str,
        *,
        display_name: str | None = None,
        mode: AgeInteractionMode | None = None,
        interests: list[str] | None = None,
        daily_limit_seconds: int | None = None,
        math_stage: str | None = None,
        english_stage: str | None = None,
    ) -> ChildProfile:
        with self._connect() as conn:
            row = conn.execute(
                """
                UPDATE children
                SET display_name = COALESCE(?, display_name), mode = COALESCE(?, mode),
                    interests_json = COALESCE(?, interests_json),
                    daily_limit_seconds = COALESCE(?, daily_limit_seconds),
                    math_stage = COALESCE(?, math_stage), english_stage = COALESCE(?, english_stage)
                WHERE id = ? RETURNING *
                """,
                (
                    (display_name or "").strip() or None,
                    mode,
                    json.dumps(interests, ensure_ascii=False) if interests is not None else None,
                    daily_limit_seconds,
                    math_stage,
                    english_stage,
                    child_id,
                ),
            ).fetchone()
            if row is None:
                raise KeyError(f"Unknown child_id: {child_id}")
            return self._row_to_child(row)

    def list_mastery(self, child_id: str, domain: str | None = None) -> list[MasteryRecord]:
        with self._connect() as conn:
            query = "SELECT * FROM mastery WHERE child_id = ?" + (
                " AND domain = ?" if domain else ""
            )
            params = (child_id, domain) if domain else (child_id,)
            rows = conn.execute(query, params).fetchall()
            return [
                MasteryRecord(**{**dict(r), "needs_review": bool(r["needs_review"])}) for r in rows
            ]

    def record_word_listen(self, child_id: str, word_id: str) -> MasteryRecord:
        with self._connect() as conn:
            row = conn.execute(
                """INSERT INTO mastery (child_id, domain, skill_id, listen_count, last_practiced)
                   VALUES (?, 'english', ?, 1, ?)
                   ON CONFLICT (child_id, domain, skill_id) DO UPDATE SET
                       listen_count = listen_count + 1, last_practiced = excluded.last_practiced
                   RETURNING *""",
                (child_id, word_id, datetime.now().isoformat(timespec="seconds")),
            ).fetchone()
            return MasteryRecord(**dict(row))

    def record_attempt(self, attempt: LearningAttempt) -> MasteryRecord:
        now_iso = datetime.now().isoformat(timespec="seconds")
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute(
                "SELECT * FROM mastery WHERE child_id = ? AND domain = ? AND skill_id = ?",
                (attempt.child_id, attempt.domain, attempt.skill_id),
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
                (child_id, domain, skill_id, level, streak, wrong_streak,
                 total_attempts, correct_attempts, needs_review, last_practiced)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(child_id, domain, skill_id) DO UPDATE SET
                    level = excluded.level, streak = excluded.streak,
                    wrong_streak = excluded.wrong_streak, total_attempts = excluded.total_attempts,
                    correct_attempts = excluded.correct_attempts,
                    needs_review = excluded.needs_review, last_practiced = excluded.last_practiced
                RETURNING *
                """,
                (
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

    def get_session_stats(self, child_id: str, on_date: date | None = None) -> SessionStats:
        target = (on_date or date.today()).isoformat()
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM daily_sessions WHERE child_id = ? AND session_date = ?",
                (child_id, target),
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
        self, child_id: str, delta_seconds: int, on_date: date | None = None
    ) -> SessionStats:
        target = (on_date or date.today()).isoformat()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO daily_sessions (child_id, session_date, elapsed_seconds)
                VALUES (?, ?, ?)
                ON CONFLICT(child_id, session_date) DO UPDATE SET
                    elapsed_seconds = daily_sessions.elapsed_seconds + excluded.elapsed_seconds
                """,
                (child_id, target, max(0, min(delta_seconds, 1800))),
            )
        return self.get_session_stats(child_id, on_date=date.fromisoformat(target))

    def increment_completed_missions(
        self, child_id: str, on_date: date | None = None
    ) -> SessionStats:
        target = (on_date or date.today()).isoformat()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO daily_sessions (child_id, session_date, completed_missions)
                VALUES (?, ?, 1)
                ON CONFLICT(child_id, session_date) DO UPDATE SET
                    completed_missions = daily_sessions.completed_missions + 1
                """,
                (child_id, target),
            )
        return self.get_session_stats(child_id, on_date=date.fromisoformat(target))

    def grant_bonus_seconds(
        self, child_id: str, *, pin: str, bonus_seconds: int = 300, on_date: date | None = None
    ) -> bool:
        target = (on_date or date.today()).isoformat()
        with self._connect() as conn:
            pin_row = conn.execute("SELECT value FROM settings WHERE key = 'parent_pin'").fetchone()
            saved_pin = str(pin_row["value"]) if pin_row is not None else ""
            if not saved_pin or not hmac.compare_digest(pin.strip().encode(), saved_pin.encode()):
                return False
            conn.execute(
                """
                INSERT INTO daily_sessions (child_id, session_date, bonus_seconds)
                VALUES (?, ?, ?)
                ON CONFLICT(child_id, session_date) DO UPDATE SET
                    bonus_seconds = daily_sessions.bonus_seconds + excluded.bonus_seconds
                """,
                (child_id, target, max(60, bonus_seconds)),
            )
            return True

    def save_sticker(self, sticker: EarnedSticker) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO stickers
                (id, child_id, english_phrase, icon_key, color_hex, quantity,
                 image_url, sketch_url, model_used, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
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

    def list_stickers(self, child_id: str) -> list[EarnedSticker]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM stickers WHERE child_id = ? ORDER BY created_at DESC LIMIT 30",
                (child_id,),
            ).fetchall()
            return [EarnedSticker(**dict(r)) for r in rows]

    def delete_sticker(self, child_id: str, sticker_id: str) -> EarnedSticker | None:
        with self._connect() as conn:
            row = conn.execute(
                "DELETE FROM stickers WHERE child_id = ? AND id = ? RETURNING *",
                (child_id, sticker_id),
            ).fetchone()
            return EarnedSticker(**dict(row)) if row else None

    def save_report(self, report: ParentReport, *, complete_mission: bool = False) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO parent_reports (child_id, report_date, payload_json)
                VALUES (?, ?, ?)
                """,
                (report.child_id, report.report_date, report.model_dump_json()),
            )

            if complete_mission:
                conn.execute(
                    """INSERT INTO daily_sessions (child_id, session_date, completed_missions)
                       VALUES (?, ?, 1) ON CONFLICT(child_id, session_date) DO UPDATE
                       SET completed_missions = completed_missions + 1""",
                    (report.child_id, report.report_date),
                )

    def get_latest_report(self, child_id: str) -> ParentReport | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT payload_json FROM parent_reports WHERE child_id = ? ORDER BY report_date DESC LIMIT 1",
                (child_id,),
            ).fetchone()
            return ParentReport.model_validate_json(row["payload_json"]) if row else None

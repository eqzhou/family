"""Cohesive store for child daily session history and parent battle reports."""

from __future__ import annotations

import sqlite3
from collections.abc import Callable
from contextlib import AbstractContextManager
from datetime import date, timedelta

from qinzi_hub.domain.models import ParentReport, SessionStats
from qinzi_hub.repository.child_profiles import ChildProfiles
from qinzi_hub.time_utils import app_today

ConnectionFactory = Callable[[], AbstractContextManager[sqlite3.Connection]]


class LearnerHistoryStore:
    """Tenant-scoped queries for multi-day learning trends and parent reports."""

    def __init__(self, connect: ConnectionFactory) -> None:
        self._connect = connect

    def list_session_history(
        self,
        user_id: str,
        child_id: str,
        *,
        days: int = 14,
        end_date: date | None = None,
    ) -> list[SessionStats]:
        if days < 1 or days > 365:
            raise ValueError("查询天数须在 1～365 之间")
        anchor = end_date or app_today()
        start = anchor - timedelta(days=days - 1)
        with self._connect() as conn:
            ChildProfiles._require_child(conn, user_id, child_id)
            rows = conn.execute(
                """SELECT * FROM daily_sessions
                WHERE user_id = ? AND child_id = ? AND session_date >= ? AND session_date <= ?
                ORDER BY session_date ASC""",
                (user_id, child_id, start.isoformat(), anchor.isoformat()),
            ).fetchall()
        by_day = {
            row["session_date"]: SessionStats(
                child_id=child_id,
                session_date=date.fromisoformat(row["session_date"]),
                elapsed_seconds=row["elapsed_seconds"],
                bonus_seconds=row["bonus_seconds"],
                completed_missions=row["completed_missions"],
            )
            for row in rows
        }
        return [
            by_day.get((start + timedelta(days=offset)).isoformat())
            or SessionStats(child_id=child_id, session_date=start + timedelta(days=offset))
            for offset in range(days)
        ]

    def save_report(
        self, user_id: str, report: ParentReport, *, complete_mission: bool = False
    ) -> None:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            ChildProfiles._require_child(conn, user_id, report.child_id)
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
        with self._connect() as conn:
            ChildProfiles._require_child(conn, user_id, child_id)
            row = conn.execute(
                "SELECT payload_json FROM parent_reports WHERE user_id = ? AND child_id = ? ORDER BY report_date DESC LIMIT 1",
                (user_id, child_id),
            ).fetchone()
            return ParentReport.model_validate_json(row["payload_json"]) if row else None

    def list_reports(
        self, user_id: str, child_id: str, *, limit: int = 14
    ) -> list[ParentReport]:
        if limit < 1 or limit > 365:
            raise ValueError("战报数量须在 1～365 之间")
        with self._connect() as conn:
            ChildProfiles._require_child(conn, user_id, child_id)
            rows = conn.execute(
                """SELECT payload_json FROM parent_reports
                WHERE user_id = ? AND child_id = ?
                ORDER BY report_date DESC LIMIT ?""",
                (user_id, child_id, limit),
            ).fetchall()
            return [ParentReport.model_validate_json(r["payload_json"]) for r in rows]

"""Cohesive store for child daily session history and parent battle reports."""

from __future__ import annotations

import logging
import sqlite3
from collections.abc import Callable
from contextlib import AbstractContextManager
from datetime import date, timedelta

from pydantic import ValidationError
from qinzi_hub.domain.models import ParentReport, SessionStats
from qinzi_hub.domain.spaced_repetition import parse_practiced_date
from qinzi_hub.domain.weekly_summary import WeeklyWholeChildSignals
from qinzi_hub.repository.child_profiles import ChildProfiles
from qinzi_hub.time_utils import app_today

logger = logging.getLogger(__name__)
ConnectionFactory = Callable[[], AbstractContextManager[sqlite3.Connection]]

_GENERIC_STRENGTH = "保持了轻松积极的探索状态与手眼协调互动"
_GENERIC_FOCUS = "节奏轻松自然，顺着孩子兴趣每天玩一会儿就好"


def _dedup_merge(first: list[str], second: list[str], *, limit: int) -> list[str]:
    merged: list[str] = []
    for item in (*first, *second):
        cleaned = item.strip()
        if cleaned and cleaned not in merged:
            merged.append(cleaned)
    return merged[:limit]


def merge_parent_reports(existing: ParentReport, incoming: ParentReport) -> ParentReport:
    """Merge two same-day parent reports without overwriting earlier track progress."""
    existing_tracks = existing.track_summaries or ([existing.summary_headline] if existing.summary_headline else [])
    incoming_tracks = incoming.track_summaries or ([incoming.summary_headline] if incoming.summary_headline else [])
    track_summaries = _dedup_merge(existing_tracks, incoming_tracks, limit=8)

    raw_strengths = _dedup_merge(existing.strengths, incoming.strengths, limit=8)
    strengths = [s for s in raw_strengths if s != _GENERIC_STRENGTH] or raw_strengths
    raw_focus = _dedup_merge(existing.focus_points, incoming.focus_points, limit=8)
    focus_points = [f for f in raw_focus if f != _GENERIC_FOCUS] or raw_focus

    headline = "；".join(track_summaries) if len(track_summaries) > 1 else (
        track_summaries[0] if track_summaries else incoming.summary_headline
    )
    return ParentReport(
        child_id=incoming.child_id,
        report_date=incoming.report_date,
        summary_headline=headline,
        strengths=strengths[:6],
        focus_points=focus_points[:6],
        dinner_table_prompts=_dedup_merge(
            existing.dinner_table_prompts, incoming.dinner_table_prompts, limit=6
        ),
        practiced_skills=_dedup_merge(
            existing.practiced_skills, incoming.practiced_skills, limit=24
        ),
        struggled_skills=_dedup_merge(
            existing.struggled_skills, incoming.struggled_skills, limit=24
        ),
        english_words=_dedup_merge(existing.english_words, incoming.english_words, limit=30),
        track_summaries=track_summaries,
    )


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
            existing_row = conn.execute(
                """SELECT payload_json FROM parent_reports
                WHERE user_id = ? AND child_id = ? AND report_date = ?""",
                (user_id, report.child_id, report.report_date),
            ).fetchone()
            final_report = report
            if existing_row is not None:
                try:
                    existing = ParentReport.model_validate_json(existing_row["payload_json"])
                except ValidationError:
                    logger.warning(
                        "Invalid existing parent_report JSON for child=%s date=%s; replacing",
                        report.child_id,
                        report.report_date,
                    )
                else:
                    final_report = merge_parent_reports(existing, report)
            conn.execute(
                """
                INSERT INTO parent_reports (user_id, child_id, report_date, payload_json)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(child_id, report_date) DO UPDATE SET payload_json=excluded.payload_json
                WHERE parent_reports.user_id = excluded.user_id
                """,
                (user_id, final_report.child_id, final_report.report_date, final_report.model_dump_json()),
            )
            if complete_mission:
                conn.execute(
                    """INSERT INTO daily_sessions (user_id, child_id, session_date, completed_missions)
                       VALUES (?, ?, ?, 1) ON CONFLICT(child_id, session_date) DO UPDATE
                       SET completed_missions = completed_missions + 1 WHERE daily_sessions.user_id = excluded.user_id""",
                    (user_id, final_report.child_id, final_report.report_date),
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

    def get_weekly_whole_child_signals(
        self,
        user_id: str,
        child_id: str,
        *,
        end_date: date | None = None,
    ) -> WeeklyWholeChildSignals:
        anchor = end_date or app_today()
        start = anchor - timedelta(days=6)
        start_iso, end_iso = start.isoformat(), anchor.isoformat()
        with self._connect() as conn:
            ChildProfiles._require_child(conn, user_id, child_id)
            sticker_rows = conn.execute(
                "SELECT created_at FROM stickers WHERE user_id = ? AND child_id = ? ORDER BY created_at DESC LIMIT 200",
                (user_id, child_id),
            ).fetchall()
            book_rows = conn.execute(
                "SELECT created_at FROM storybooks WHERE user_id = ? AND child_id = ? ORDER BY created_at DESC LIMIT 200",
                (user_id, child_id),
            ).fetchall()
            read_stars = conn.execute(
                """SELECT COUNT(*) AS cnt FROM star_events
                WHERE user_id = ? AND child_id = ? AND event_date >= ? AND event_date <= ?
                  AND source IN ('storybook_read', 'bedtime_read', 'bedtime_create')""",
                (user_id, child_id, start_iso, end_iso),
            ).fetchone()
            habit_rows = conn.execute(
                """SELECT c.id, h.category
                FROM family_habit_checkins c
                LEFT JOIN family_habits h ON h.id = c.habit_id AND h.user_id = c.user_id
                WHERE c.user_id = ? AND c.child_id = ?
                  AND c.checkin_date >= ? AND c.checkin_date <= ?""",
                (user_id, child_id, start_iso, end_iso),
            ).fetchall()
            milestone_cnt = conn.execute(
                """SELECT COUNT(*) AS cnt FROM growth_milestones
                WHERE user_id = ? AND child_id = ?
                  AND happened_date >= ? AND happened_date <= ?
                  AND category IN ('outing', 'body_growth', 'first_time')""",
                (user_id, child_id, start_iso, end_iso),
            ).fetchone()

        artworks_7d = sum(
            1
            for r in sticker_rows
            if (d := parse_practiced_date(r["created_at"])) is not None and start <= d <= anchor
        )
        books_created_7d = sum(
            1
            for r in book_rows
            if (d := parse_practiced_date(r["created_at"])) is not None and start <= d <= anchor
        )
        outdoor_habits_7d = sum(1 for r in habit_rows if str(r["category"] or "") == "outdoor")
        return WeeklyWholeChildSignals(
            artworks_created_7d=artworks_7d,
            storybooks_activity_7d=books_created_7d + int(read_stars["cnt"] if read_stars else 0),
            habit_checkins_7d=len(habit_rows),
            outdoor_or_milestones_7d=outdoor_habits_7d + int(milestone_cnt["cnt"] if milestone_cnt else 0),
        )

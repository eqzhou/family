"""Tenant-isolated SQLite store for Family Moments (家庭时光) habits and daily check-ins."""

from __future__ import annotations

import sqlite3
import uuid
from contextlib import AbstractContextManager
from datetime import date, timedelta
from pathlib import Path

from qinzi_hub.domain.models import ChildProfile
from qinzi_hub.repository.schema import initialize_database
from qinzi_hub.repository.sqlite_conn import enable_sqlite_wal, open_sqlite_connection
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.time_utils import app_now, app_today

from family_moments.domain import (
    ALLOWED_HABIT_ICONS,
    DEFAULT_FAMILY_HABITS,
    WEEKDAY_NAMES_ZH,
    CheckinHabitResult,
    CreateHabitReq,
    DailyCompanionCell,
    FamilyHabitItem,
    FamilyMomentsOverview,
)


def _compute_streak_days(active_dates: set[str], today: date) -> int:
    """Count consecutive companionship days ending today (or yesterday if not checked yet today)."""
    cursor = today if today.isoformat() in active_dates else (today - timedelta(days=1))
    streak = 0
    while cursor.isoformat() in active_dates:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


class FamilyMomentsStore:
    """SQLite persistence for household companionship habits, check-ins, and streak calendars."""

    def __init__(self, db_path: Path) -> None:
        self._db_path = db_path
        self._db_path.parent.mkdir(parents=True, exist_ok=True)
        enable_sqlite_wal(self._db_path)
        with self._connect() as conn:
            initialize_database(conn)

    def _connect(self) -> AbstractContextManager[sqlite3.Connection]:
        return open_sqlite_connection(self._db_path)

    @staticmethod
    def _ensure_defaults(conn: sqlite3.Connection, user_id: str, child_id: str) -> None:
        existing = conn.execute(
            "SELECT 1 FROM family_habits WHERE user_id = ? AND child_id = ? LIMIT 1",
            (user_id, child_id),
        ).fetchone()
        if existing is not None:
            return
        now_iso = app_now().isoformat(timespec="seconds")
        for idx, (title, sub, icon, stars) in enumerate(DEFAULT_FAMILY_HABITS):
            conn.execute(
                """
                INSERT INTO family_habits
                (id, user_id, child_id, title_zh, subtitle_zh, icon_key,
                 reward_stars, is_active, sort_order, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
                """,
                (
                    f"hab-{uuid.uuid4().hex[:10]}",
                    user_id,
                    child_id,
                    title,
                    sub,
                    icon,
                    stars,
                    idx,
                    now_iso,
                ),
            )

    def get_overview(
        self, user_id: str, child: ChildProfile, *, on_date: date | None = None
    ) -> FamilyMomentsOverview:
        today = on_date or app_today()
        today_iso = today.isoformat()
        with self._connect() as conn:
            has_habits = (
                conn.execute(
                    "SELECT 1 FROM family_habits WHERE user_id = ? AND child_id = ? LIMIT 1",
                    (user_id, child.id),
                ).fetchone()
                is not None
            )
            if has_habits:
                conn.execute("BEGIN")
            else:
                conn.execute("BEGIN IMMEDIATE")
                self._ensure_defaults(conn, user_id, child.id)
            habit_rows = conn.execute(
                """
                SELECT * FROM family_habits
                WHERE user_id = ? AND child_id = ? AND is_active = 1
                ORDER BY sort_order ASC, created_at ASC
                """,
                (user_id, child.id),
            ).fetchall()
            today_rows = conn.execute(
                """
                SELECT habit_id, note_zh FROM family_habit_checkins
                WHERE user_id = ? AND child_id = ? AND checkin_date = ?
                """,
                (user_id, child.id, today_iso),
            ).fetchall()
            history_rows = conn.execute(
                """
                SELECT checkin_date, COUNT(*) AS cnt FROM family_habit_checkins
                WHERE user_id = ? AND child_id = ?
                GROUP BY checkin_date
                """,
                (user_id, child.id),
            ).fetchall()

        today_map = {str(r["habit_id"]): str(r["note_zh"]) for r in today_rows}
        counts_by_date = {str(r["checkin_date"]): int(r["cnt"]) for r in history_rows}
        habits = [
            FamilyHabitItem(
                id=str(r["id"]),
                child_id=child.id,
                title_zh=str(r["title_zh"]),
                subtitle_zh=str(r["subtitle_zh"]),
                icon_key=str(r["icon_key"]),
                reward_stars=int(r["reward_stars"]),
                checked_today=str(r["id"]) in today_map,
                today_note_zh=today_map.get(str(r["id"]), ""),
            )
            for r in habit_rows
        ]
        week_calendar: list[DailyCompanionCell] = []
        week_total = 0
        for offset in range(6, -1, -1):
            day = today - timedelta(days=offset)
            day_iso = day.isoformat()
            cnt = counts_by_date.get(day_iso, 0)
            week_total += cnt
            week_calendar.append(
                DailyCompanionCell(
                    date_iso=day_iso,
                    weekday_zh=WEEKDAY_NAMES_ZH[day.weekday()],
                    checked_count=cnt,
                    active=cnt > 0,
                )
            )
        active_dates = {d for d, c in counts_by_date.items() if c > 0}
        return FamilyMomentsOverview(
            child_id=child.id,
            child_name=child.display_name,
            today_iso=today_iso,
            today_checked_count=sum(1 for h in habits if h.checked_today),
            total_habits=len(habits),
            streak_days=_compute_streak_days(active_dates, today),
            week_checkins_total=week_total,
            week_calendar=week_calendar,
            habits=habits,
        )

    def checkin_habit(
        self,
        user_id: str,
        child: ChildProfile,
        *,
        habit_id: str,
        note_zh: str = "",
        stars_store: StarsRepository | None = None,
        on_date: date | None = None,
    ) -> CheckinHabitResult:
        today = on_date or app_today()
        today_iso = today.isoformat()
        clean_note = note_zh.strip()
        now_iso = app_now().isoformat(timespec="seconds")

        stars_earned = 0
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            self._ensure_defaults(conn, user_id, child.id)
            hab = conn.execute(
                """
                SELECT * FROM family_habits
                WHERE user_id = ? AND child_id = ? AND id = ? AND is_active = 1
                """,
                (user_id, child.id, habit_id),
            ).fetchone()
            if hab is None:
                raise KeyError("未找到该陪伴打卡项")
            existing = conn.execute(
                """
                SELECT id FROM family_habit_checkins
                WHERE user_id = ? AND child_id = ? AND habit_id = ? AND checkin_date = ?
                """,
                (user_id, child.id, habit_id, today_iso),
            ).fetchone()
            already_checked = existing is not None
            reward_stars = int(hab["reward_stars"])
            habit_title = str(hab["title_zh"])
            if already_checked:
                if clean_note:
                    conn.execute(
                        "UPDATE family_habit_checkins SET note_zh = ? WHERE id = ?",
                        (clean_note, str(existing["id"])),
                    )
            else:
                conn.execute(
                    """
                    INSERT INTO family_habit_checkins
                    (id, user_id, child_id, habit_id, checkin_date, note_zh, stars_awarded, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        f"chk-{uuid.uuid4().hex[:10]}",
                        user_id,
                        child.id,
                        habit_id,
                        today_iso,
                        clean_note,
                        reward_stars,
                        now_iso,
                    ),
                )
                if stars_store is not None:
                    award = stars_store.award_stars_in_conn(
                        conn,
                        user_id,
                        child.id,
                        delta=reward_stars,
                        source="family_habit",
                        source_key=f"habit:{habit_id}:{today_iso}",
                        reason_zh=f"家庭时光打卡「{habit_title}」",
                    )
                    stars_earned = award.delta_applied

        return CheckinHabitResult(
            checked=True,
            already_checked=already_checked,
            stars_earned=stars_earned,
            overview=self.get_overview(user_id, child, on_date=today),
        )

    def create_habit(
        self, user_id: str, child_id: str, req: CreateHabitReq
    ) -> FamilyHabitItem:
        icon = req.icon_key if req.icon_key in ALLOWED_HABIT_ICONS else "star"
        now_iso = app_now().isoformat(timespec="seconds")
        habit_id = f"hab-{uuid.uuid4().hex[:10]}"
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            self._ensure_defaults(conn, user_id, child_id)
            count_row = conn.execute(
                "SELECT COUNT(*) AS cnt FROM family_habits WHERE user_id = ? AND child_id = ? AND is_active = 1",
                (user_id, child_id),
            ).fetchone()
            if count_row and int(count_row["cnt"]) >= 12:
                raise ValueError("每个宝贝最多保留 12 项日常陪伴习惯哦")
            conn.execute(
                """
                INSERT INTO family_habits
                (id, user_id, child_id, title_zh, subtitle_zh, icon_key,
                 reward_stars, is_active, sort_order, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, 1, 99, ?)
                """,
                (
                    habit_id,
                    user_id,
                    child_id,
                    req.title_zh.strip(),
                    req.subtitle_zh.strip(),
                    icon,
                    req.reward_stars,
                    now_iso,
                ),
            )
        return FamilyHabitItem(
            id=habit_id,
            child_id=child_id,
            title_zh=req.title_zh.strip(),
            subtitle_zh=req.subtitle_zh.strip(),
            icon_key=icon,
            reward_stars=req.reward_stars,
        )

    def archive_habit(self, user_id: str, child_id: str, habit_id: str) -> bool:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            cur = conn.execute(
                """
                UPDATE family_habits SET is_active = 0
                WHERE user_id = ? AND child_id = ? AND id = ? AND is_active = 1
                """,
                (user_id, child_id, habit_id),
            )
            return cur.rowcount > 0

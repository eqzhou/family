"""Tenant-isolated SQLite store for Family Moments (家庭时光) habits, check-ins, and history."""

from __future__ import annotations

import sqlite3
from contextlib import AbstractContextManager
from datetime import date, timedelta
from pathlib import Path

from qinzi_hub.domain.models import ChildProfile
from qinzi_hub.repository.schema import initialize_database
from qinzi_hub.repository.sqlite_conn import enable_sqlite_wal, open_sqlite_connection
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.time_utils import app_today

from family_moments.checkins import (
    apply_checkin_in_conn,
    batch_checkin_in_conn,
    revoke_checkin_in_conn,
)
from family_moments.domain import (
    AGE_HABIT_TEMPLATES,
    WEEKDAY_NAMES_ZH,
    BatchCheckinReq,
    BatchCheckinResult,
    CheckinHabitResult,
    CompanionRole,
    CreateHabitReq,
    DailyCompanionCell,
    FamilyHabitItem,
    FamilyHistoryResponse,
    FamilyMomentsOverview,
    RevokeCheckinResult,
    UpdateHabitReq,
)
from family_moments.habit_admin import (
    create_habit_in_conn,
    ensure_default_habits,
    reorder_habits_in_conn,
    restore_habit_in_conn,
    row_to_basic_habit,
    update_habit_in_conn,
)
from family_moments.helpers import (
    compute_family_badges,
    compute_streak_days,
    compute_weekly_goal,
    is_habit_scheduled_on,
    normalize_month_str,
    normalize_role,
    query_month_history,
    validate_checkin_date,
    validate_revoke_date,
)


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

    def get_overview(
        self, user_id: str, child: ChildProfile, *, on_date: date | None = None
    ) -> FamilyMomentsOverview:
        today = on_date or app_today()
        yesterday = today - timedelta(days=1)
        today_iso, yesterday_iso = today.isoformat(), yesterday.isoformat()
        week_start = today - timedelta(days=today.weekday())
        week_start_iso, week_end_iso = week_start.isoformat(), (week_start + timedelta(days=6)).isoformat()

        with self._connect() as conn:
            has_habits = conn.execute(
                "SELECT 1 FROM family_habits WHERE user_id = ? AND child_id = ? LIMIT 1",
                (user_id, child.id),
            ).fetchone() is not None
            if has_habits:
                conn.execute("BEGIN")
            else:
                conn.execute("BEGIN IMMEDIATE")
                ensure_default_habits(conn, user_id, child.id)
            all_rows = conn.execute(
                """SELECT * FROM family_habits WHERE user_id = ? AND child_id = ?
                   ORDER BY is_active DESC, sort_order ASC, created_at ASC""",
                (user_id, child.id),
            ).fetchall()
            recent_rows = conn.execute(
                """SELECT habit_id, checkin_date, note_zh, companion_role, photo_url, mood_tag
                   FROM family_habit_checkins
                   WHERE user_id = ? AND child_id = ? AND checkin_date IN (?, ?)""",
                (user_id, child.id, today_iso, yesterday_iso),
            ).fetchall()
            week_habit_rows = conn.execute(
                """SELECT habit_id, COUNT(*) AS cnt FROM family_habit_checkins
                   WHERE user_id = ? AND child_id = ? AND checkin_date >= ? AND checkin_date <= ?
                   GROUP BY habit_id""",
                (user_id, child.id, week_start_iso, week_end_iso),
            ).fetchall()
            history_rows = conn.execute(
                """SELECT checkin_date, COUNT(*) AS cnt FROM family_habit_checkins
                   WHERE user_id = ? AND child_id = ? GROUP BY checkin_date""",
                (user_id, child.id),
            ).fetchall()
            weekly_goal = compute_weekly_goal(conn, user_id, today)

        today_map: dict[str, sqlite3.Row] = {}
        yest_map: dict[str, sqlite3.Row] = {}
        for r in recent_rows:
            if str(r["checkin_date"]) == today_iso:
                today_map[str(r["habit_id"])] = r
            elif str(r["checkin_date"]) == yesterday_iso:
                yest_map[str(r["habit_id"])] = r
        week_done_map = {str(r["habit_id"]): int(r["cnt"]) for r in week_habit_rows}
        counts_by_date = {str(r["checkin_date"]): int(r["cnt"]) for r in history_rows}

        habits: list[FamilyHabitItem] = []
        archived: list[FamilyHabitItem] = []
        for r in all_rows:
            base = row_to_basic_habit(r, child.id)
            t_row, y_row = today_map.get(base.id), yest_map.get(base.id)
            item = base.model_copy(
                update={
                    "scheduled_today": is_habit_scheduled_on(base.schedule_rule, today),
                    "week_done_count": week_done_map.get(base.id, 0),
                    "checked_today": t_row is not None,
                    "today_note_zh": str(t_row["note_zh"] or "") if t_row else "",
                    "today_companion_role": normalize_role(t_row["companion_role"]) if t_row else "family",
                    "today_photo_url": str(t_row["photo_url"] or "") if t_row else "",
                    "today_mood_tag": str(t_row["mood_tag"] or "") if t_row else "",
                    "yesterday_checked": y_row is not None,
                    "yesterday_note_zh": str(y_row["note_zh"] or "") if y_row else "",
                    "yesterday_companion_role": normalize_role(y_row["companion_role"]) if y_row else "family",
                    "yesterday_photo_url": str(y_row["photo_url"] or "") if y_row else "",
                    "yesterday_mood_tag": str(y_row["mood_tag"] or "") if y_row else "",
                }
            )
            (habits if item.is_active else archived).append(item)

        week_calendar: list[DailyCompanionCell] = []
        week_total = 0
        for offset in range(6, -1, -1):
            day = today - timedelta(days=offset)
            day_iso = day.isoformat()
            cnt = counts_by_date.get(day_iso, 0)
            week_total += cnt
            week_calendar.append(
                DailyCompanionCell(
                    date_iso=day_iso, weekday_zh=WEEKDAY_NAMES_ZH[day.weekday()],
                    checked_count=cnt, active=cnt > 0,
                )
            )
        streak_days = compute_streak_days({d for d, c in counts_by_date.items() if c > 0}, today)
        return FamilyMomentsOverview(
            child_id=child.id, child_name=child.display_name, today_iso=today_iso,
            yesterday_iso=yesterday_iso, today_checked_count=sum(1 for h in habits if h.checked_today),
            total_habits=len(habits), streak_days=streak_days, week_checkins_total=week_total,
            week_calendar=week_calendar, habits=habits, archived_habits=archived,
            badges=compute_family_badges(streak_days), weekly_goal=weekly_goal,
            habit_templates=list(AGE_HABIT_TEMPLATES),
        )

    def get_history(self, user_id: str, child_id: str, *, month: str | None = None) -> FamilyHistoryResponse:
        month_str = normalize_month_str(month, app_today())
        with self._connect() as conn:
            return query_month_history(conn, user_id, child_id, month_str)

    def checkin_habit(
        self,
        user_id: str,
        child: ChildProfile,
        *,
        habit_id: str,
        note_zh: str = "",
        clear_note: bool = False,
        checkin_date: str | None = None,
        companion_role: CompanionRole | None = None,
        photo_url: str | None = None,
        mood_tag: str = "",
        sync_to_growth_album: bool = False,
        stars_store: StarsRepository | None = None,
        on_date: date | None = None,
    ) -> CheckinHabitResult:
        res, _ = self.checkin_habit_with_media(
            user_id, child, habit_id=habit_id, note_zh=note_zh, clear_note=clear_note,
            checkin_date=checkin_date, companion_role=companion_role, photo_url=photo_url,
            mood_tag=mood_tag, sync_to_growth_album=sync_to_growth_album,
            stars_store=stars_store, on_date=on_date,
        )
        return res

    def checkin_habit_with_media(
        self, user_id: str, child: ChildProfile, *, habit_id: str, note_zh: str = "",
        clear_note: bool = False, checkin_date: str | None = None,
        companion_role: CompanionRole | None = None, photo_url: str | None = None,
        mood_tag: str = "", sync_to_growth_album: bool = False,
        stars_store: StarsRepository | None = None, on_date: date | None = None,
    ) -> tuple[CheckinHabitResult, list[str]]:
        today = on_date or app_today()
        target_date = validate_checkin_date(checkin_date, today)
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            already_checked, stars_earned, removed = apply_checkin_in_conn(
                conn, user_id=user_id, child_id=child.id, habit_id=habit_id,
                target_date=target_date, note_zh=note_zh, clear_note=clear_note,
                companion_role=companion_role, photo_url=photo_url, mood_tag=mood_tag,
                sync_to_growth_album=sync_to_growth_album, stars_store=stars_store,
            )
        return (
            CheckinHabitResult(
                checked=True, already_checked=already_checked, stars_earned=stars_earned,
                overview=self.get_overview(user_id, child, on_date=today),
            ),
            removed,
        )

    def revoke_checkin(
        self, user_id: str, child: ChildProfile, *, habit_id: str,
        checkin_date: str | None = None, stars_store: StarsRepository | None = None,
        on_date: date | None = None,
    ) -> tuple[RevokeCheckinResult, list[str]]:
        today = on_date or app_today()
        target_iso = validate_revoke_date(checkin_date, today).isoformat()
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            revoked, already_revoked, stars_reverted, removed_ids = revoke_checkin_in_conn(
                conn, user_id=user_id, child_id=child.id, habit_id=habit_id,
                target_iso=target_iso, stars_store=stars_store,
            )
        return (
            RevokeCheckinResult(
                revoked=revoked, already_revoked=already_revoked, stars_reverted=stars_reverted,
                overview=self.get_overview(user_id, child, on_date=today),
            ),
            removed_ids,
        )

    def batch_checkin(
        self, user_id: str, req: BatchCheckinReq, *,
        stars_store: StarsRepository | None = None, on_date: date | None = None,
    ) -> BatchCheckinResult:
        res, _ = self.batch_checkin_with_media(
            user_id, req, stars_store=stars_store, on_date=on_date
        )
        return res

    def batch_checkin_with_media(
        self, user_id: str, req: BatchCheckinReq, *,
        stars_store: StarsRepository | None = None, on_date: date | None = None,
    ) -> tuple[BatchCheckinResult, list[str]]:
        today = on_date or app_today()
        target_date = validate_checkin_date(req.checkin_date, today)
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            results, total_stars, removed = batch_checkin_in_conn(
                conn, user_id=user_id, req=req, target_date=target_date, stars_store=stars_store
            )
        return BatchCheckinResult(items=results, total_stars_earned=total_stars), removed

    def create_habit(self, user_id: str, child_id: str, req: CreateHabitReq) -> FamilyHabitItem:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            return create_habit_in_conn(conn, user_id, child_id, req)

    def update_habit(
        self, user_id: str, child_id: str, habit_id: str, req: UpdateHabitReq
    ) -> FamilyHabitItem:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            return update_habit_in_conn(conn, user_id, child_id, habit_id, req)

    def reorder_habits(self, user_id: str, child_id: str, ordered_ids: list[str]) -> None:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            reorder_habits_in_conn(conn, user_id, child_id, ordered_ids)

    def archive_habit(self, user_id: str, child_id: str, habit_id: str) -> bool:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            cur = conn.execute(
                """UPDATE family_habits SET is_active = 0
                   WHERE user_id = ? AND child_id = ? AND id = ? AND is_active = 1""",
                (user_id, child_id, habit_id),
            )
            return cur.rowcount > 0

    def restore_habit(self, user_id: str, child_id: str, habit_id: str) -> FamilyHabitItem:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            return restore_habit_in_conn(conn, user_id, child_id, habit_id)

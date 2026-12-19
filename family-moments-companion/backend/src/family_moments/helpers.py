"""Pure helpers and read queries for schedules, badges, weekly goals, and month history."""

from __future__ import annotations

import re
import sqlite3
from datetime import date, timedelta

from qinzi_hub.time_utils import app_now

from family_moments.domain import (
    CompanionRole,
    FamilyBadgeItem,
    FamilyHistoryDaySummary,
    FamilyHistoryEntry,
    FamilyHistoryResponse,
    FamilyWeeklyGoal,
    HabitCategory,
    HabitScheduleRule,
    HabitTimeOfDay,
)

_ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_ISO_MONTH_RE = re.compile(r"^\d{4}-\d{2}$")

_VALID_ROLES: frozenset[str] = frozenset({"family", "mom", "dad", "grandparents"})
_VALID_CATEGORIES: frozenset[str] = frozenset(
    {"companion", "reading", "outdoor", "self_care", "chore", "sleep", "social"}
)
_VALID_TIMES: frozenset[str] = frozenset({"any", "morning", "after_school", "bedtime"})
_VALID_RULES: frozenset[str] = frozenset({"daily", "weekdays", "weekends", "weekly_3", "weekly_5"})


def normalize_role(raw: object) -> CompanionRole:
    val = str(raw or "family").strip()
    return val if val in _VALID_ROLES else "family"  # type: ignore[return-value]


def normalize_category(raw: object) -> HabitCategory:
    val = str(raw or "companion").strip()
    return val if val in _VALID_CATEGORIES else "companion"  # type: ignore[return-value]


def normalize_time_of_day(raw: object) -> HabitTimeOfDay:
    val = str(raw or "any").strip()
    return val if val in _VALID_TIMES else "any"  # type: ignore[return-value]


def normalize_schedule_rule(raw: object) -> HabitScheduleRule:
    val = str(raw or "daily").strip()
    return val if val in _VALID_RULES else "daily"  # type: ignore[return-value]


def is_habit_scheduled_on(rule: HabitScheduleRule, day: date) -> bool:
    """Return whether a habit is scheduled for the given calendar day."""
    weekday = day.weekday()
    if rule == "weekdays":
        return weekday < 5
    if rule == "weekends":
        return weekday >= 5
    return True


def weekly_target_for_rule(rule: HabitScheduleRule) -> int:
    """Return target weekly completions for a schedule rule."""
    mapping: dict[HabitScheduleRule, int] = {
        "daily": 7,
        "weekdays": 5,
        "weekends": 2,
        "weekly_3": 3,
        "weekly_5": 5,
    }
    return mapping.get(rule, 7)


def validate_checkin_date(raw: str | None, today: date) -> date:
    """Allow check-in only for today or yesterday backfill (within 24h calendar window)."""
    if not raw or not raw.strip():
        return today
    cleaned = raw.strip()
    if not _ISO_DATE_RE.fullmatch(cleaned):
        raise ValueError("日期格式需为 YYYY-MM-DD")
    parsed = date.fromisoformat(cleaned)
    yesterday = today - timedelta(days=1)
    if parsed > today:
        raise ValueError("不能提前打卡未来的日期")
    if parsed < yesterday:
        raise ValueError("补签仅支持昨日（24 小时内）")
    return parsed


def validate_revoke_date(raw: str | None, today: date) -> date:
    """Allow revoking accidental check-ins strictly on today."""
    if not raw or not raw.strip():
        return today
    cleaned = raw.strip()
    if not _ISO_DATE_RE.fullmatch(cleaned):
        raise ValueError("日期格式需为 YYYY-MM-DD")
    parsed = date.fromisoformat(cleaned)
    if parsed != today:
        raise ValueError("仅支持撤销今日的误点打卡记录")
    return parsed


def compute_streak_days(active_dates: set[str], today: date) -> int:
    """Count consecutive companionship days ending today (or yesterday if not checked yet today)."""
    cursor = today if today.isoformat() in active_dates else (today - timedelta(days=1))
    streak = 0
    while cursor.isoformat() in active_dates:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


def compute_family_badges(streak_days: int) -> list[FamilyBadgeItem]:
    """Compute 7 / 21 / 30 day companionship streak badges."""
    specs = (
        (7, "暖心一周小徽章"),
        (21, "默契三周养成家"),
        (30, "满月陪伴闪光星"),
    )
    return [
        FamilyBadgeItem(
            days=target,
            title_zh=title,
            unlocked=streak_days >= target,
            progress=min(streak_days, target),
        )
        for target, title in specs
    ]


def compute_weekly_goal(
    conn: sqlite3.Connection, user_id: str, today: date
) -> FamilyWeeklyGoal:
    """Aggregate this calendar week's check-ins across all children in the family."""
    week_start = today - timedelta(days=today.weekday())
    week_end = week_start + timedelta(days=6)
    child_rows = conn.execute(
        "SELECT id FROM children WHERE user_id = ?", (user_id,)
    ).fetchall()
    child_count = max(1, len(child_rows))
    target = child_count * 12

    rows = conn.execute(
        """SELECT child_id, COUNT(*) AS cnt FROM family_habit_checkins
           WHERE user_id = ? AND checkin_date >= ? AND checkin_date <= ?
           GROUP BY child_id""",
        (user_id, week_start.isoformat(), week_end.isoformat()),
    ).fetchall()
    contrib = {str(r["child_id"]): int(r["cnt"]) for r in rows}
    total = sum(contrib.values())
    return FamilyWeeklyGoal(
        week_start=week_start.isoformat(),
        week_end=week_end.isoformat(),
        target_checkins=target,
        current_checkins=total,
        completed=total >= target,
        child_contributions=contrib,
    )


def sync_checkin_to_growth_milestone_in_conn(
    conn: sqlite3.Connection,
    *,
    checkin_id: str,
    user_id: str,
    child_id: str,
    habit_title: str,
    note_zh: str,
    checkin_date: str,
    icon_key: str,
    photo_url: str,
) -> None:
    """Idempotently mirror a family check-in into Tiny Steps growth_milestones."""
    milestone_id = f"mls-fm-{checkin_id}"
    import json

    media_json = json.dumps([photo_url] if photo_url else [], ensure_ascii=False)
    now_iso = app_now().isoformat(timespec="seconds")
    conn.execute(
        """
        INSERT INTO growth_milestones
        (id, user_id, child_id, category, title_zh, note_zh, happened_date,
         icon_key, height_cm, weight_kg, media_urls_json, audio_url, location_zh, created_at)
        VALUES (?, ?, ?, 'proud_moment', ?, ?, ?, ?, NULL, NULL, ?, '', '', ?)
        ON CONFLICT(id) DO UPDATE SET
            title_zh = excluded.title_zh,
            note_zh = excluded.note_zh,
            media_urls_json = excluded.media_urls_json
        WHERE growth_milestones.user_id = excluded.user_id
          AND growth_milestones.child_id = excluded.child_id
        """,
        (
            milestone_id,
            user_id,
            child_id,
            f"家庭时光：{habit_title}",
            note_zh,
            checkin_date,
            icon_key or "star",
            media_json,
            now_iso,
        ),
    )


def normalize_month_str(raw: str | None, fallback: date) -> str:
    if not raw or not raw.strip():
        return fallback.isoformat()[:7]
    cleaned = raw.strip()
    if not _ISO_MONTH_RE.fullmatch(cleaned):
        raise ValueError("月份格式需为 YYYY-MM")
    year_num = int(cleaned[:4])
    month_num = int(cleaned[5:7])
    if year_num < 1990 or year_num > 2100 or month_num < 1 or month_num > 12:
        raise ValueError("月份超出有效范围")
    return cleaned


def query_month_history(
    conn: sqlite3.Connection, user_id: str, child_id: str, month_str: str
) -> FamilyHistoryResponse:
    """Query daily counts and full memory wall waterfall entries for one YYYY-MM month."""
    start_iso = f"{month_str}-01"
    end_iso = f"{month_str}-31"
    rows = conn.execute(
        """
        SELECT c.id, c.habit_id, c.checkin_date, c.note_zh, c.stars_awarded,
               c.companion_role, c.photo_url, c.mood_tag, c.created_at,
               h.title_zh AS habit_title_zh, h.icon_key, h.category
        FROM family_habit_checkins c
        LEFT JOIN family_habits h ON h.id = c.habit_id AND h.user_id = c.user_id
        WHERE c.user_id = ? AND c.child_id = ?
          AND c.checkin_date >= ? AND c.checkin_date <= ?
        ORDER BY c.checkin_date DESC, c.created_at DESC
        """,
        (user_id, child_id, start_iso, end_iso),
    ).fetchall()

    day_counts: dict[str, int] = {}
    day_photos: dict[str, bool] = {}
    entries: list[FamilyHistoryEntry] = []
    for r in rows:
        d_iso = str(r["checkin_date"])
        photo = str(r["photo_url"] or "")
        day_counts[d_iso] = day_counts.get(d_iso, 0) + 1
        if photo:
            day_photos[d_iso] = True
        entries.append(
            FamilyHistoryEntry(
                id=str(r["id"]),
                habit_id=str(r["habit_id"]),
                habit_title_zh=str(r["habit_title_zh"] or "已归档习惯"),
                icon_key=str(r["icon_key"] or "star"),
                category=str(r["category"] or "companion"),
                checkin_date=d_iso,
                note_zh=str(r["note_zh"] or ""),
                companion_role=normalize_role(r["companion_role"]),
                photo_url=photo,
                mood_tag=str(r["mood_tag"] or ""),
                stars_awarded=int(r["stars_awarded"] or 0),
                created_at=str(r["created_at"] or ""),
            )
        )

    days = [
        FamilyHistoryDaySummary(
            date_iso=d_iso,
            checked_count=day_counts[d_iso],
            has_photo=day_photos.get(d_iso, False),
        )
        for d_iso in sorted(day_counts.keys())
    ]
    return FamilyHistoryResponse(
        child_id=child_id,
        month=month_str,
        total_checkins=len(entries),
        days=days,
        entries=entries,
    )

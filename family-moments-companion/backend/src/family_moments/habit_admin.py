"""Habit CRUD, sorting, archiving, and restore helpers for Family Moments."""

from __future__ import annotations

import sqlite3
import uuid

from qinzi_hub.time_utils import app_now

from family_moments.domain import (
    ALLOWED_HABIT_ICONS,
    DEFAULT_FAMILY_HABITS,
    CreateHabitReq,
    FamilyHabitItem,
    UpdateHabitReq,
)
from family_moments.helpers import (
    normalize_category,
    normalize_schedule_rule,
    normalize_time_of_day,
    weekly_target_for_rule,
)

MAX_ACTIVE_HABITS = 12


def ensure_default_habits(conn: sqlite3.Connection, user_id: str, child_id: str) -> None:
    existing = conn.execute(
        "SELECT 1 FROM family_habits WHERE user_id = ? AND child_id = ? LIMIT 1",
        (user_id, child_id),
    ).fetchone()
    if existing is not None:
        return
    now_iso = app_now().isoformat(timespec="seconds")
    for idx, (title, sub, icon, stars, cat, tod, rule) in enumerate(DEFAULT_FAMILY_HABITS):
        conn.execute(
            """
            INSERT INTO family_habits
            (id, user_id, child_id, title_zh, subtitle_zh, icon_key,
             reward_stars, is_active, sort_order, created_at, category, time_of_day, schedule_rule)
            VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)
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
                cat,
                tod,
                rule,
            ),
        )


def row_to_basic_habit(row: sqlite3.Row, child_id: str) -> FamilyHabitItem:
    keys = set(row.keys())
    rule = normalize_schedule_rule(row["schedule_rule"] if "schedule_rule" in keys else "daily")
    return FamilyHabitItem(
        id=str(row["id"]),
        child_id=child_id,
        title_zh=str(row["title_zh"]),
        subtitle_zh=str(row["subtitle_zh"] or ""),
        icon_key=str(row["icon_key"] or "star"),
        reward_stars=int(row["reward_stars"]),
        category=normalize_category(row["category"] if "category" in keys else "companion"),
        time_of_day=normalize_time_of_day(row["time_of_day"] if "time_of_day" in keys else "any"),
        schedule_rule=rule,
        is_active=bool(row["is_active"]),
        sort_order=int(row["sort_order"] or 0),
        week_target_count=weekly_target_for_rule(rule),
    )


def create_habit_in_conn(
    conn: sqlite3.Connection, user_id: str, child_id: str, req: CreateHabitReq
) -> FamilyHabitItem:
    ensure_default_habits(conn, user_id, child_id)
    count_row = conn.execute(
        "SELECT COUNT(*) AS cnt FROM family_habits WHERE user_id = ? AND child_id = ? AND is_active = 1",
        (user_id, child_id),
    ).fetchone()
    active_count = int(count_row["cnt"]) if count_row else 0
    if active_count >= MAX_ACTIVE_HABITS:
        raise ValueError("每个宝贝最多保留 12 项日常陪伴习惯哦")
    icon = req.icon_key if req.icon_key in ALLOWED_HABIT_ICONS else "star"
    sort_order = req.sort_order if req.sort_order is not None else active_count
    habit_id = f"hab-{uuid.uuid4().hex[:10]}"
    now_iso = app_now().isoformat(timespec="seconds")
    row = conn.execute(
        """
        INSERT INTO family_habits
        (id, user_id, child_id, title_zh, subtitle_zh, icon_key,
         reward_stars, is_active, sort_order, created_at, category, time_of_day, schedule_rule)
        VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)
        RETURNING *
        """,
        (
            habit_id,
            user_id,
            child_id,
            req.title_zh.strip(),
            req.subtitle_zh.strip(),
            icon,
            req.reward_stars,
            sort_order,
            now_iso,
            req.category,
            req.time_of_day,
            req.schedule_rule,
        ),
    ).fetchone()
    return row_to_basic_habit(row, child_id)


def update_habit_in_conn(
    conn: sqlite3.Connection,
    user_id: str,
    child_id: str,
    habit_id: str,
    req: UpdateHabitReq,
) -> FamilyHabitItem:
    existing = conn.execute(
        "SELECT * FROM family_habits WHERE user_id = ? AND child_id = ? AND id = ?",
        (user_id, child_id, habit_id),
    ).fetchone()
    if existing is None:
        raise KeyError("未找到该陪伴习惯")
    fields = req.model_fields_set
    keys = set(existing.keys())
    title_zh = (
        req.title_zh.strip()
        if ("title_zh" in fields and req.title_zh is not None)
        else str(existing["title_zh"])
    )
    subtitle_zh = (
        (req.subtitle_zh or "").strip() if "subtitle_zh" in fields else str(existing["subtitle_zh"] or "")
    )
    icon_key = (
        (req.icon_key if req.icon_key in ALLOWED_HABIT_ICONS else "star")
        if ("icon_key" in fields and req.icon_key is not None)
        else str(existing["icon_key"] or "star")
    )
    reward_stars = (
        int(req.reward_stars)
        if ("reward_stars" in fields and req.reward_stars is not None)
        else int(existing["reward_stars"])
    )
    category = (
        req.category
        if ("category" in fields and req.category is not None)
        else normalize_category(existing["category"] if "category" in keys else "companion")
    )
    time_of_day = (
        req.time_of_day
        if ("time_of_day" in fields and req.time_of_day is not None)
        else normalize_time_of_day(existing["time_of_day"] if "time_of_day" in keys else "any")
    )
    schedule_rule = (
        req.schedule_rule
        if ("schedule_rule" in fields and req.schedule_rule is not None)
        else normalize_schedule_rule(existing["schedule_rule"] if "schedule_rule" in keys else "daily")
    )
    sort_order = (
        int(req.sort_order)
        if ("sort_order" in fields and req.sort_order is not None)
        else int(existing["sort_order"] or 0)
    )
    row = conn.execute(
        """
        UPDATE family_habits
        SET title_zh = ?, subtitle_zh = ?, icon_key = ?, reward_stars = ?,
            category = ?, time_of_day = ?, schedule_rule = ?, sort_order = ?
        WHERE user_id = ? AND child_id = ? AND id = ?
        RETURNING *
        """,
        (
            title_zh,
            subtitle_zh,
            icon_key,
            reward_stars,
            category,
            time_of_day,
            schedule_rule,
            sort_order,
            user_id,
            child_id,
            habit_id,
        ),
    ).fetchone()
    return row_to_basic_habit(row, child_id)


def reorder_habits_in_conn(
    conn: sqlite3.Connection, user_id: str, child_id: str, ordered_ids: list[str]
) -> None:
    seen: set[str] = set()
    order = 0
    for hid in ordered_ids:
        clean_id = hid.strip()
        if not clean_id or clean_id in seen:
            continue
        seen.add(clean_id)
        conn.execute(
            """UPDATE family_habits SET sort_order = ?
               WHERE user_id = ? AND child_id = ? AND id = ? AND is_active = 1""",
            (order, user_id, child_id, clean_id),
        )
        order += 1


def restore_habit_in_conn(
    conn: sqlite3.Connection, user_id: str, child_id: str, habit_id: str
) -> FamilyHabitItem:
    existing = conn.execute(
        "SELECT * FROM family_habits WHERE user_id = ? AND child_id = ? AND id = ?",
        (user_id, child_id, habit_id),
    ).fetchone()
    if existing is None:
        raise KeyError("未找到该归档习惯")
    if bool(existing["is_active"]):
        return row_to_basic_habit(existing, child_id)
    count_row = conn.execute(
        "SELECT COUNT(*) AS cnt FROM family_habits WHERE user_id = ? AND child_id = ? AND is_active = 1",
        (user_id, child_id),
    ).fetchone()
    if count_row and int(count_row["cnt"]) >= MAX_ACTIVE_HABITS:
        raise ValueError("最多同时启用 12 项陪伴习惯，请先归档一项后再恢复")
    row = conn.execute(
        """UPDATE family_habits SET is_active = 1
           WHERE user_id = ? AND child_id = ? AND id = ?
           RETURNING *""",
        (user_id, child_id, habit_id),
    ).fetchone()
    return row_to_basic_habit(row, child_id)

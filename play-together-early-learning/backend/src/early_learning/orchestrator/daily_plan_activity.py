"""SQLite reader for real, non-skipped daily completion events backing the 3-step plan."""

from __future__ import annotations

import json
import sqlite3
from pathlib import Path
from typing import Literal

from qinzi_hub.domain.spaced_repetition import parse_practiced_date
from qinzi_hub.repository.sqlite_conn import open_sqlite_connection

PlanBucket = Literal["math", "english", "whole_child"]

_MATH_STAR_SOURCES = frozenset({"math_lab", "spatial_time", "toddler_play", "printable_worksheet"})
_ENGLISH_STAR_SOURCES = frozenset({"phonics_lab", "vocab_wall", "toddler_english", "forest_theater"})
_WHOLE_CHILD_STAR_SOURCES = frozenset(
    {"storybook_read", "storybook_create", "bedtime_read", "bedtime_create", "drawing_create", "growth_milestone"}
)
_ROUND_COUNT_SOURCES = (
    _MATH_STAR_SOURCES | _ENGLISH_STAR_SOURCES | _WHOLE_CHILD_STAR_SOURCES | frozenset({"family_habit", "sibling_coplay"})
)


def is_non_skipped_completed_mission(payload_json: str) -> bool:
    """Return True only when every step in the persisted mission finished without skipping."""
    try:
        parsed = json.loads(payload_json)
    except (ValueError, TypeError):
        return False
    if not isinstance(parsed, dict):
        return False
    session = parsed.get("session")
    if not isinstance(session, dict):
        return False
    steps = session.get("steps")
    if not isinstance(steps, list) or not steps:
        return False
    for step in steps:
        if not isinstance(step, dict):
            return False
        if not step.get("completed") or step.get("outcome") == "skipped":
            return False
    return True


def _collect_in_conn(
    conn: sqlite3.Connection,
    user_id: str,
    child_id: str,
    today_iso: str,
) -> tuple[dict[PlanBucket, str], int, dict[str, int], bool]:
    star_rows = conn.execute(
        """SELECT source, COUNT(*) AS cnt FROM star_events
           WHERE user_id = ? AND child_id = ? AND event_date = ? AND delta > 0
           GROUP BY source""",
        (user_id, child_id, today_iso),
    ).fetchall()
    by_source: dict[str, int] = {str(r["source"]): int(r["cnt"]) for r in star_rows}

    mission_rows = conn.execute(
        """SELECT track, payload_json FROM active_missions
           WHERE user_id = ? AND child_id = ? AND session_date = ? AND completed = 1""",
        (user_id, child_id, today_iso),
    ).fetchall()
    math_missions_done = 0
    english_missions_done = 0
    for mr in mission_rows:
        if not is_non_skipped_completed_mission(str(mr["payload_json"])):
            continue
        track = str(mr["track"])
        if track == "math":
            math_missions_done += 1
        elif track == "english":
            english_missions_done += 1

    habit_cnt = int(
        conn.execute(
            """SELECT COUNT(*) FROM family_habit_checkins
               WHERE user_id = ? AND child_id = ? AND checkin_date = ?""",
            (user_id, child_id, today_iso),
        ).fetchone()[0]
    )
    milestone_cnt = int(
        conn.execute(
            """SELECT COUNT(*) FROM growth_milestones
               WHERE user_id = ? AND child_id = ? AND happened_date = ?""",
            (user_id, child_id, today_iso),
        ).fetchone()[0]
    )
    sticker_today = sum(
        1
        for r in conn.execute(
            "SELECT created_at FROM stickers WHERE user_id = ? AND child_id = ?",
            (user_id, child_id),
        ).fetchall()
        if (d := parse_practiced_date(str(r["created_at"]))) is not None and d.isoformat() == today_iso
    )
    book_today = sum(
        1
        for r in conn.execute(
            "SELECT created_at FROM storybooks WHERE user_id = ? AND child_id = ?",
            (user_id, child_id),
        ).fetchall()
        if (d := parse_practiced_date(str(r["created_at"]))) is not None and d.isoformat() == today_iso
    )

    bucket_evidence: dict[PlanBucket, str] = {}
    if math_missions_done > 0:
        bucket_evidence["math"] = "完成数学闯关"
    elif by_source.get("math_lab", 0) > 0:
        bucket_evidence["math"] = "完成数感实验"
    elif by_source.get("spatial_time", 0) > 0:
        bucket_evidence["math"] = "完成空间与时钟练习"
    elif by_source.get("toddler_play", 0) > 0:
        bucket_evidence["math"] = "完成宝宝数学角"
    elif by_source.get("printable_worksheet", 0) > 0:
        bucket_evidence["math"] = "完成纸面练习打卡"

    if english_missions_done > 0:
        bucket_evidence["english"] = "完成英语闯关"
    elif by_source.get("phonics_lab", 0) > 0:
        bucket_evidence["english"] = "完成自然拼读练习"
    elif by_source.get("vocab_wall", 0) > 0:
        bucket_evidence["english"] = "完成单词墙练习"
    elif by_source.get("toddler_english", 0) > 0:
        bucket_evidence["english"] = "完成宝宝磨耳朵"
    elif by_source.get("forest_theater", 0) > 0:
        bucket_evidence["english"] = "完成森林小剧场"

    if habit_cnt > 0:
        bucket_evidence["whole_child"] = "完成家庭时光打卡"
    elif by_source.get("bedtime_read", 0) > 0 or by_source.get("bedtime_create", 0) > 0:
        bucket_evidence["whole_child"] = "完成晚安伴睡故事"
    elif by_source.get("storybook_read", 0) > 0 or by_source.get("storybook_create", 0) > 0 or book_today > 0:
        bucket_evidence["whole_child"] = "完成绘本共读创作"
    elif by_source.get("drawing_create", 0) > 0 or sticker_today > 0:
        bucket_evidence["whole_child"] = "完成神笔涂鸦作品"
    elif by_source.get("growth_milestone", 0) > 0 or milestone_cnt > 0:
        bucket_evidence["whole_child"] = "记录小脚印里程碑"

    rounds_by_source: dict[str, int] = {
        src: by_source[src] for src in sorted(_ROUND_COUNT_SOURCES) if by_source.get(src, 0) > 0
    }
    if math_missions_done > 0:
        rounds_by_source["math_mission"] = math_missions_done
    if english_missions_done > 0:
        rounds_by_source["english_mission"] = english_missions_done
    if habit_cnt > 0:
        rounds_by_source["family_habit"] = max(rounds_by_source.get("family_habit", 0), habit_cnt)
    if milestone_cnt > 0:
        rounds_by_source["growth_milestone"] = max(rounds_by_source.get("growth_milestone", 0), milestone_cnt)

    bonus_claimed = by_source.get("daily_plan_bonus", 0) > 0
    return bucket_evidence, sum(rounds_by_source.values()), rounds_by_source, bonus_claimed


def collect_today_activity(
    db_path: Path, user_id: str, child_id: str, today_iso: str
) -> tuple[dict[PlanBucket, str], int, dict[str, int], bool]:
    """Read real completion evidence for (user_id, child_id, today_iso) from SQLite."""
    with open_sqlite_connection(db_path) as conn:
        return _collect_in_conn(conn, user_id, child_id, today_iso)

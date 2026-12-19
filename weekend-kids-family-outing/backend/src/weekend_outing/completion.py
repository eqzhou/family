"""Atomic outing completion transaction: review, photos, milestones, check-in, and +2 stars."""

from __future__ import annotations

import json
import sqlite3
import uuid

from qinzi_hub.repository.media_checks import find_referenced_media_ids_in_conn
from qinzi_hub.repository.media_store import (
    MediaValidationError,
    extract_media_id_from_url,
)
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.time_utils import app_now, app_today

from weekend_outing.domain import (
    MAX_OUTING_PHOTOS,
    CompleteOutingPlanReq,
    OutingPlan,
    dedupe_ids,
)

# Mirrors family_moments.domain.DEFAULT_FAMILY_HABITS so auto-seeding a brand-new child
# preserves all 4 default habits instead of blocking FamilyMomentsView from seeding the rest.
_STANDARD_HABIT_SEEDS: tuple[tuple[str, str, str, int, str, str, str], ...] = (
    ("亲子共读 10 分钟", "一起翻一本绘本或听一段晚安故事", "studio_storybook", 2, "reading", "bedtime", "daily"),
    ("户外跑跳晒太阳", "散步、拍球或观察路边的花草小虫", "frog", 2, "outdoor", "after_school", "daily"),
    ("自己收拾小玩具", "玩完把积木和画笔送回收纳篮", "bear", 1, "chore", "after_school", "daily"),
    ("睡前聊聊开心事", "和爸妈分享今天最开心的一件小事", "star", 1, "sleep", "bedtime", "daily"),
)
_MAX_ACTIVE_HABITS = 12


def validate_household_children_in_conn(
    conn: sqlite3.Connection, user_id: str, raw_child_ids: list[str]
) -> list[str]:
    """Deduplicate child IDs and assert every ID belongs to ``user_id``."""
    child_ids = dedupe_ids(raw_child_ids)
    for cid in child_ids:
        exists = conn.execute(
            "SELECT 1 FROM children WHERE user_id = ? AND id = ?",
            (user_id, cid),
        ).fetchone()
        if exists is None:
            raise KeyError("未找到参与的孩子档案")
    return child_ids


def validate_household_photo_urls_in_conn(
    conn: sqlite3.Connection, user_id: str, raw_urls: list[str]
) -> list[str]:
    """Verify every photo URL is an owned private image (photo/sketch) of this household."""
    cleaned = dedupe_ids(raw_urls)
    if len(cleaned) > MAX_OUTING_PHOTOS:
        raise ValueError(f"单次出游复盘最多上传 {MAX_OUTING_PHOTOS} 张照片")
    verified: list[str] = []
    for url in cleaned:
        media_id = extract_media_id_from_url(url)
        if media_id is None:
            raise MediaValidationError("仅支持已上传的家庭私有照片链接")
        row = conn.execute(
            """SELECT m.id
               FROM family_media m
               JOIN children c ON c.id = m.child_id AND c.user_id = m.user_id
               WHERE m.user_id = ? AND m.id = ? AND m.kind IN ('photo', 'sketch')""",
            (user_id, media_id),
        ).fetchone()
        if row is None:
            raise MediaValidationError("引用的出游照片不存在或无权使用")
        canonical = f"/api/media/{media_id}"
        if canonical not in verified:
            verified.append(canonical)
    return verified


def _get_or_create_outdoor_habit_id(
    conn: sqlite3.Connection, user_id: str, child_id: str, now_iso: str
) -> str | None:
    has_any = conn.execute(
        "SELECT 1 FROM family_habits WHERE user_id = ? AND child_id = ? LIMIT 1",
        (user_id, child_id),
    ).fetchone()
    if has_any is None:
        for idx, (title, sub, icon, stars, cat, tod, rule) in enumerate(_STANDARD_HABIT_SEEDS):
            conn.execute(
                """INSERT INTO family_habits
                   (id, user_id, child_id, title_zh, subtitle_zh, icon_key,
                    reward_stars, is_active, sort_order, created_at, category, time_of_day, schedule_rule)
                   VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)""",
                (f"hab-{uuid.uuid4().hex[:10]}", user_id, child_id, title, sub, icon, stars, idx, now_iso, cat, tod, rule),
            )
    outdoor = conn.execute(
        """SELECT id FROM family_habits
           WHERE user_id = ? AND child_id = ? AND category = 'outdoor' AND is_active = 1
           ORDER BY sort_order ASC, created_at ASC LIMIT 1""",
        (user_id, child_id),
    ).fetchone()
    if outdoor is not None:
        return str(outdoor["id"])
    cnt_row = conn.execute(
        "SELECT COUNT(*) AS cnt FROM family_habits WHERE user_id = ? AND child_id = ? AND is_active = 1",
        (user_id, child_id),
    ).fetchone()
    active_cnt = int(cnt_row["cnt"]) if cnt_row else 0
    if active_cnt >= _MAX_ACTIVE_HABITS:
        return None
    hab_id = f"hab-{uuid.uuid4().hex[:10]}"
    conn.execute(
        """INSERT INTO family_habits
           (id, user_id, child_id, title_zh, subtitle_zh, icon_key,
            reward_stars, is_active, sort_order, created_at, category, time_of_day, schedule_rule)
           VALUES (?, ?, ?, '周末户外探索', '和家人一起走出家门探索自然与新地方', 'frog',
                   2, 1, ?, ?, 'outdoor', 'after_school', 'weekends')""",
        (hab_id, user_id, child_id, active_cnt, now_iso),
    )
    return hab_id


def build_bedtime_memory_seed(
    *,
    plan_title: str,
    place_name: str,
    child_names: list[str],
    quote_zh: str,
    notes_zh: str,
) -> str:
    """Create a concise warm sentence (<=140 chars) ready for Story Nest prefill."""
    who = "、".join(child_names[:3]) if child_names else "宝贝"
    where = place_name.strip() or plan_title.strip()
    parts = [f"今天{who}和家人一起去了「{where}」"]
    clean_quote = quote_zh.strip()
    clean_note = notes_zh.strip()
    if clean_quote:
        parts.append(f"宝贝开心说：“{clean_quote}”")
    elif clean_note:
        parts.append(clean_note)
    else:
        parts.append("完成了一次温暖的零屏幕户外探险")
    return "，".join(parts)[:120]


def collect_unreferenced_media_ids_in_conn(
    conn: sqlite3.Connection, user_id: str, candidate_urls: list[str]
) -> list[str]:
    """Return media IDs from ``candidate_urls`` no longer referenced by any household table."""
    candidate_ids = dedupe_ids(
        [mid for url in candidate_urls if (mid := extract_media_id_from_url(url))]
    )
    if not candidate_ids:
        return []
    still_used = find_referenced_media_ids_in_conn(conn, user_id, candidate_ids)
    return [mid for mid in candidate_ids if mid not in still_used]


def execute_complete_outing_in_conn(
    conn: sqlite3.Connection,
    *,
    user_id: str,
    plan_id: str,
    plan_row: sqlite3.Row,
    existing_plan: OutingPlan,
    req: CompleteOutingPlanReq,
    stars_store: StarsRepository | None,
) -> tuple[bool, dict[str, int], list[str], list[str], str]:
    """Atomically finalize an outing plan exactly once inside an active BEGIN IMMEDIATE txn."""
    if str(plan_row["status"]) == "completed":
        return True, {}, [], [], existing_plan.bedtime_memory_seed_zh

    raw_participants = (
        req.participant_child_ids
        if req.participant_child_ids is not None
        else existing_plan.participant_child_ids
    )
    participants = validate_household_children_in_conn(conn, user_id, raw_participants)
    verified_photos = validate_household_photo_urls_in_conn(conn, user_id, req.photo_urls)

    child_names: list[str] = []
    for cid in participants:
        c_row = conn.execute(
            "SELECT display_name FROM children WHERE user_id = ? AND id = ?",
            (user_id, cid),
        ).fetchone()
        if c_row is not None:
            child_names.append(str(c_row["display_name"]))

    seed_text = build_bedtime_memory_seed(
        plan_title=existing_plan.title_zh,
        place_name=existing_plan.place_name_zh,
        child_names=child_names,
        quote_zh=req.review_quote_zh,
        notes_zh=req.review_notes_zh,
    )
    now_iso = app_now().isoformat(timespec="seconds")
    today_iso = app_today().isoformat()
    milestone_date = (
        existing_plan.planned_date
        if existing_plan.planned_date and existing_plan.planned_date <= today_iso
        else today_iso
    )
    photos_json = json.dumps(verified_photos, ensure_ascii=False)
    cur = conn.execute(
        """UPDATE outing_plans
           SET status = 'completed',
               participant_child_ids_json = ?,
               review_rating = ?,
               review_notes_zh = ?,
               review_quote_zh = ?,
               review_photos_json = ?,
               bedtime_memory_seed_zh = ?,
               completed_at = ?,
               updated_at = ?
           WHERE user_id = ? AND id = ? AND status = 'planned'""",
        (
            json.dumps(participants, ensure_ascii=False),
            req.review_rating,
            req.review_notes_zh.strip(),
            req.review_quote_zh.strip(),
            photos_json,
            seed_text,
            now_iso,
            now_iso,
            user_id,
            plan_id,
        ),
    )
    if cur.rowcount == 0:
        return True, {}, [], [], existing_plan.bedtime_memory_seed_zh

    if existing_plan.place_id:
        conn.execute(
            """UPDATE outing_places
               SET visited_count = visited_count + 1, updated_at = ?
               WHERE user_id = ? AND id = ?""",
            (now_iso, user_id, existing_plan.place_id),
        )

    stars_by_child: dict[str, int] = {}
    milestones_created: list[str] = []
    checkins_created: list[str] = []
    note_parts = [f"评分 {req.review_rating}/5"]
    if req.review_quote_zh.strip():
        note_parts.append(f"金句：“{req.review_quote_zh.strip()}”")
    if req.review_notes_zh.strip():
        note_parts.append(req.review_notes_zh.strip())
    milestone_note = " · ".join(note_parts)[:400]

    for cid in participants:
        mls_id = f"mls-out-{plan_id}-{cid}"
        mls_cur = conn.execute(
            """INSERT INTO growth_milestones
               (id, user_id, child_id, category, title_zh, note_zh, happened_date,
                icon_key, height_cm, weight_kg, media_urls_json, audio_url, location_zh, created_at)
               VALUES (?, ?, ?, 'outing', ?, ?, ?, 'kite', NULL, NULL, ?, '', ?, ?)
               ON CONFLICT(id) DO NOTHING""",
            (
                mls_id,
                user_id,
                cid,
                f"周末出游：{existing_plan.title_zh}"[:80],
                milestone_note,
                milestone_date,
                photos_json,
                existing_plan.place_name_zh[:60],
                now_iso,
            ),
        )
        if mls_cur.rowcount > 0:
            milestones_created.append(mls_id)

        hab_id = _get_or_create_outdoor_habit_id(conn, user_id, cid, now_iso)
        if hab_id is not None:
            chk_id = f"chk-{uuid.uuid4().hex[:10]}"
            chk_cur = conn.execute(
                """INSERT INTO family_habit_checkins
                   (id, user_id, child_id, habit_id, checkin_date, note_zh, stars_awarded,
                    companion_role, photo_url, mood_tag, created_at)
                   VALUES (?, ?, ?, ?, ?, ?, 0, 'family', ?, 'happy', ?)
                   ON CONFLICT(user_id, child_id, habit_id, checkin_date) DO NOTHING""",
                (
                    chk_id,
                    user_id,
                    cid,
                    hab_id,
                    today_iso,
                    f"周末出游「{existing_plan.title_zh}」"[:120],
                    verified_photos[0] if verified_photos else "",
                    now_iso,
                ),
            )
            if chk_cur.rowcount > 0:
                checkins_created.append(chk_id)

        if stars_store is not None:
            award = stars_store.award_stars_in_conn(
                conn,
                user_id,
                cid,
                delta=2,
                source="weekend_outing",
                source_key=f"outing:complete:{plan_id}",
                reason_zh=f"完成周末出游「{existing_plan.title_zh}」",
            )
            stars_by_child[cid] = award.delta_applied
        else:
            stars_by_child[cid] = 0

    return False, stars_by_child, milestones_created, checkins_created, seed_text

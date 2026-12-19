"""Atomic check-in, revoke/re-sign, and multi-child batch check-in transaction helpers."""

from __future__ import annotations

import sqlite3
import uuid
from datetime import date

from qinzi_hub.repository.media_store import (
    extract_media_id_from_url,
    validate_owned_media_url_in_conn,
)
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.time_utils import app_now

from family_moments.domain import (
    BatchCheckinItemResult,
    BatchCheckinReq,
    CompanionRole,
)
from family_moments.habit_admin import ensure_default_habits
from family_moments.helpers import sync_checkin_to_growth_milestone_in_conn


def apply_checkin_in_conn(
    conn: sqlite3.Connection,
    *,
    user_id: str,
    child_id: str,
    habit_id: str,
    target_date: date,
    note_zh: str,
    clear_note: bool,
    companion_role: CompanionRole | None,
    photo_url: str | None,
    mood_tag: str,
    sync_to_growth_album: bool,
    stars_store: StarsRepository | None,
) -> tuple[bool, int, list[str]]:
    """Apply an idempotent check-in inside an active BEGIN IMMEDIATE transaction."""
    target_iso = target_date.isoformat()
    clean_note = note_zh.strip()
    now_iso = app_now().isoformat(timespec="seconds")
    ensure_default_habits(conn, user_id, child_id)
    hab = conn.execute(
        """SELECT * FROM family_habits
           WHERE user_id = ? AND child_id = ? AND id = ? AND is_active = 1""",
        (user_id, child_id, habit_id),
    ).fetchone()
    if hab is None:
        raise KeyError("未找到该陪伴打卡项")

    verified_photo: str | None = None
    if photo_url is not None:
        verified_photo = (
            validate_owned_media_url_in_conn(
                conn, user_id, child_id, photo_url, allowed_kinds=("photo", "sketch")
            )
            if photo_url.strip()
            else ""
        )

    existing = conn.execute(
        """SELECT * FROM family_habit_checkins
           WHERE user_id = ? AND child_id = ? AND habit_id = ? AND checkin_date = ?""",
        (user_id, child_id, habit_id, target_iso),
    ).fetchone()
    habit_title = str(hab["title_zh"])
    habit_icon = str(hab["icon_key"] or "star")
    reward_stars = int(hab["reward_stars"])
    removed_media_ids: list[str] = []

    if existing is not None:
        chk_id = str(existing["id"])
        final_note = "" if clear_note else (clean_note if clean_note else str(existing["note_zh"] or ""))
        old_photo = str(existing["photo_url"] or "")
        final_photo = old_photo if verified_photo is None else verified_photo
        final_mood = mood_tag.strip() if mood_tag else str(existing["mood_tag"] or "")
        final_role: str = (
            companion_role
            if companion_role is not None
            else (str(existing["companion_role"] or "family") or "family")
        )
        conn.execute(
            """UPDATE family_habit_checkins
               SET note_zh = ?, companion_role = ?, photo_url = ?, mood_tag = ?
               WHERE id = ? AND user_id = ? AND child_id = ?""",
            (final_note, final_role, final_photo, final_mood, chk_id, user_id, child_id),
        )
        old_mid = extract_media_id_from_url(old_photo)
        new_mid = extract_media_id_from_url(final_photo)
        if old_mid and old_mid != new_mid:
            removed_media_ids.append(old_mid)
        if sync_to_growth_album:
            sync_checkin_to_growth_milestone_in_conn(
                conn, checkin_id=chk_id, user_id=user_id, child_id=child_id,
                habit_title=habit_title, note_zh=final_note,
                checkin_date=target_iso, icon_key=habit_icon, photo_url=final_photo,
            )
        return True, 0, removed_media_ids

    chk_id = f"chk-{uuid.uuid4().hex[:10]}"
    final_note = "" if clear_note else clean_note
    final_photo = verified_photo or ""
    conn.execute(
        """INSERT INTO family_habit_checkins
           (id, user_id, child_id, habit_id, checkin_date, note_zh, stars_awarded,
            companion_role, photo_url, mood_tag, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            chk_id, user_id, child_id, habit_id, target_iso, final_note, reward_stars,
            companion_role or "family", final_photo, mood_tag.strip(), now_iso,
        ),
    )
    stars_earned = 0
    if stars_store is not None:
        award = stars_store.award_stars_in_conn(
            conn, user_id, child_id, delta=reward_stars,
            source="family_habit", source_key=f"habit:{habit_id}:{target_iso}",
            reason_zh=f"家庭时光打卡「{habit_title}」",
        )
        stars_earned = award.delta_applied
    if sync_to_growth_album:
        sync_checkin_to_growth_milestone_in_conn(
            conn, checkin_id=chk_id, user_id=user_id, child_id=child_id,
            habit_title=habit_title, note_zh=final_note,
            checkin_date=target_iso, icon_key=habit_icon, photo_url=final_photo,
        )
    return False, stars_earned, removed_media_ids


def revoke_checkin_in_conn(
    conn: sqlite3.Connection,
    *,
    user_id: str,
    child_id: str,
    habit_id: str,
    target_iso: str,
    stars_store: StarsRepository | None,
) -> tuple[bool, bool, int, list[str]]:
    """Atomically delete one check-in, revert its star event, and drop synced milestone copy."""
    existing = conn.execute(
        """SELECT id, photo_url FROM family_habit_checkins
           WHERE user_id = ? AND child_id = ? AND habit_id = ? AND checkin_date = ?""",
        (user_id, child_id, habit_id, target_iso),
    ).fetchone()
    if existing is None:
        return False, True, 0, []
    stars_reverted = 0
    if stars_store is not None:
        stars_reverted = stars_store.revoke_stars_by_source_key_in_conn(
            conn, user_id, child_id,
            source="family_habit", source_key=f"habit:{habit_id}:{target_iso}",
        )
    chk_id = str(existing["id"])
    conn.execute(
        "DELETE FROM family_habit_checkins WHERE user_id = ? AND child_id = ? AND id = ?",
        (user_id, child_id, chk_id),
    )
    conn.execute(
        "DELETE FROM growth_milestones WHERE user_id = ? AND child_id = ? AND id = ?",
        (user_id, child_id, f"mls-fm-{chk_id}"),
    )
    if stars_store is not None:
        has_habit = conn.execute(
            "SELECT 1 FROM family_habit_checkins WHERE user_id = ? AND child_id = ? AND checkin_date = ? LIMIT 1",
            (user_id, child_id, target_iso),
        ).fetchone()
        has_other_whole = conn.execute(
            """SELECT 1 FROM star_events
               WHERE user_id = ? AND child_id = ? AND event_date = ? AND delta > 0
                 AND source IN ('storybook_read','storybook_create','bedtime_read','bedtime_create','drawing_create','growth_milestone')
               LIMIT 1""",
            (user_id, child_id, target_iso),
        ).fetchone()
        has_mls = conn.execute(
            "SELECT 1 FROM growth_milestones WHERE user_id = ? AND child_id = ? AND happened_date = ? LIMIT 1",
            (user_id, child_id, target_iso),
        ).fetchone()
        if has_habit is None and has_other_whole is None and has_mls is None:
            stars_reverted += stars_store.revoke_stars_by_source_key_in_conn(
                conn, user_id, child_id,
                source="daily_plan_bonus", source_key=f"daily_plan:{target_iso}",
            )
    removed_ids: list[str] = []
    mid = extract_media_id_from_url(str(existing["photo_url"] or ""))
    if mid:
        removed_ids.append(mid)
    return True, False, stars_reverted, removed_ids


def batch_checkin_in_conn(
    conn: sqlite3.Connection,
    *,
    user_id: str,
    req: BatchCheckinReq,
    target_date: date,
    stars_store: StarsRepository | None,
) -> tuple[list[BatchCheckinItemResult], int, list[str]]:
    """Execute a multi-child collaborative check-in inside a single atomic transaction."""
    results: list[BatchCheckinItemResult] = []
    total_stars = 0
    removed_media_ids: list[str] = []
    for target in req.targets:
        if not conn.execute(
            "SELECT 1 FROM children WHERE user_id = ? AND id = ?", (user_id, target.child_id)
        ).fetchone():
            raise KeyError("未找到孩子档案")
        already, earned, removed = apply_checkin_in_conn(
            conn, user_id=user_id, child_id=target.child_id, habit_id=target.habit_id,
            target_date=target_date, note_zh=req.note_zh, clear_note=False,
            companion_role=req.companion_role,
            photo_url=target.photo_url if target.photo_url.strip() else None,
            mood_tag=req.mood_tag, sync_to_growth_album=req.sync_to_growth_album,
            stars_store=stars_store,
        )
        removed_media_ids.extend(removed)
        total_stars += earned
        results.append(
            BatchCheckinItemResult(
                child_id=target.child_id, habit_id=target.habit_id,
                already_checked=already, stars_earned=earned,
            )
        )
    return results, total_stars, removed_media_ids

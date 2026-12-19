"""Tenant-isolated persistence for achievement badges, sticker boards, and star jar skins."""

from __future__ import annotations

import json
import sqlite3
from contextlib import AbstractContextManager
from pathlib import Path
from typing import cast

from qinzi_hub.domain.achievements import (
    ALLOWED_JAR_SKINS,
    ALLOWED_SCENES,
    BADGE_BY_ID,
    AchievementMetrics,
    LockedAssetError,
    SaveStickerBoardReq,
    StarJarSkinId,
    StickerAlbumDTO,
    StickerPlacement,
    StickerSceneId,
    compute_max_consecutive_days,
    evaluate_badges,
    evaluate_jar_skins,
)
from qinzi_hub.domain.spaced_repetition import parse_practiced_date
from qinzi_hub.repository.schema import initialize_database
from qinzi_hub.repository.sqlite_conn import enable_sqlite_wal, open_sqlite_connection
from qinzi_hub.time_utils import app_now

_SPATIAL_SKILLS = ("ordinal_queue", "symmetry_mirror", "clock_time", "hundred_skip")


def _parse_placements(raw_json: str, unlocked_ids: set[str]) -> list[StickerPlacement]:
    try:
        parsed = json.loads(raw_json or "[]")
    except (ValueError, TypeError):
        return []
    if not isinstance(parsed, list):
        return []
    items: list[StickerPlacement] = []
    for entry in parsed:
        if not isinstance(entry, dict):
            continue
        try:
            item = StickerPlacement.model_validate(entry)
        except ValueError:
            continue
        if item.badge_id in BADGE_BY_ID and item.badge_id in unlocked_ids:
            items.append(item)
    return items[:60]


def _is_bedtime_payload(payload_json: str) -> bool:
    try:
        parsed = json.loads(payload_json)
    except (ValueError, TypeError):
        return False
    if not isinstance(parsed, dict):
        return False
    theme = str(parsed.get("theme", ""))
    return theme.startswith("bedtime:") or bool(parsed.get("is_bedtime"))


def collect_child_metrics(
    conn: sqlite3.Connection, user_id: str, child_id: str
) -> AchievementMetrics:
    """Aggregate real learning, creative, reading, and companionship stats inside one connection."""
    earned_row = conn.execute(
        """SELECT COALESCE(SUM(CASE WHEN delta > 0 THEN delta ELSE 0 END), 0) AS total_earned,
                  COALESCE(SUM(CASE WHEN source = 'daily_plan_bonus' AND delta > 0 THEN 1 ELSE 0 END), 0) AS daily_slams,
                  COALESCE(SUM(CASE WHEN source = 'printable_worksheet' AND delta > 0 THEN 1 ELSE 0 END), 0) AS printables,
                  COALESCE(SUM(CASE WHEN source = 'bedtime_create' AND delta > 0 THEN 1 ELSE 0 END), 0) AS bedtime_creates,
                  COALESCE(SUM(CASE WHEN source = 'bedtime_read' AND delta > 0 THEN 1 ELSE 0 END), 0) AS bedtime_reads,
                  COALESCE(SUM(CASE WHEN source = 'sibling_coplay' AND delta > 0 THEN 1 ELSE 0 END), 0) AS coplay_events
           FROM star_events
           WHERE user_id = ? AND child_id = ?""",
        (user_id, child_id),
    ).fetchone()
    star_dates = {
        str(r["event_date"])
        for r in conn.execute(
            """SELECT DISTINCT event_date FROM star_events
               WHERE user_id = ? AND child_id = ? AND delta > 0 AND source != 'starter_backfill'""",
            (user_id, child_id),
        ).fetchall()
    }
    session_dates = {
        str(r["session_date"])
        for r in conn.execute(
            """SELECT DISTINCT session_date FROM daily_sessions
               WHERE user_id = ? AND child_id = ? AND (elapsed_seconds > 0 OR completed_missions > 0)""",
            (user_id, child_id),
        ).fetchall()
    }
    habit_date_rows = conn.execute(
        """SELECT checkin_date FROM family_habit_checkins WHERE user_id = ? AND child_id = ?""",
        (user_id, child_id),
    ).fetchall()
    habit_dates = {str(r["checkin_date"]) for r in habit_date_rows}

    mastery_rows = conn.execute(
        """SELECT domain, skill_id, level, total_attempts FROM mastery
           WHERE user_id = ? AND child_id = ?""",
        (user_id, child_id),
    ).fetchall()
    mastered_math = 0
    mastered_eng_words = 0
    spatial_practiced = 0
    for r in mastery_rows:
        domain = str(r["domain"])
        sid = str(r["skill_id"])
        level = int(r["level"])
        attempts = int(r["total_attempts"])
        if domain == "math":
            if level >= 1:
                mastered_math += 1
            if sid in _SPATIAL_SKILLS and attempts > 0:
                spatial_practiced += 1
        elif domain == "english" and level >= 1 and sid not in (
            "phonemic_rhyme",
            "phonics_letters",
            "cvc_word_family",
            "sight_words_build",
            "roleplay_theater",
            "toddler_en_chant",
            "toddler_en_listen",
            "illustrated_storybook",
            "micro_story",
            "magic_canvas",
        ) and not sid.startswith("living_room_en_"):
            mastered_eng_words += 1

    theater_row = conn.execute(
        """SELECT COALESCE(SUM(play_count), 0) AS plays FROM theater_collections
           WHERE user_id = ? AND child_id = ?""",
        (user_id, child_id),
    ).fetchone()
    artwork_row = conn.execute(
        "SELECT COUNT(*) AS cnt FROM stickers WHERE user_id = ? AND child_id = ?",
        (user_id, child_id),
    ).fetchone()
    book_rows = conn.execute(
        "SELECT payload_json FROM storybooks WHERE user_id = ? AND child_id = ?",
        (user_id, child_id),
    ).fetchall()
    regular_books = 0
    bedtime_books = 0
    for br in book_rows:
        if _is_bedtime_payload(str(br["payload_json"])):
            bedtime_books += 1
        else:
            regular_books += 1

    milestone_row = conn.execute(
        "SELECT COUNT(*) AS cnt FROM growth_milestones WHERE user_id = ? AND child_id = ?",
        (user_id, child_id),
    ).fetchone()

    all_active_dates = star_dates | session_dates | habit_dates
    # Also include dates from stickers/storybooks if created without star_events
    for tbl in ("stickers", "storybooks"):
        for tr in conn.execute(
            f"SELECT created_at FROM {tbl} WHERE user_id = ? AND child_id = ?", (user_id, child_id)
        ).fetchall():
            parsed = parse_practiced_date(str(tr["created_at"]))
            if parsed is not None:
                all_active_dates.add(parsed.isoformat())

    return AchievementMetrics(
        total_earned=int(earned_row["total_earned"]) if earned_row else 0,
        active_days_max_streak=compute_max_consecutive_days(all_active_dates),
        daily_slam_count=int(earned_row["daily_slams"]) if earned_row else 0,
        mastered_math_count=mastered_math,
        spatial_practiced_count=spatial_practiced,
        printable_completed_count=int(earned_row["printables"]) if earned_row else 0,
        mastered_english_words=mastered_eng_words,
        theater_plays=int(theater_row["plays"]) if theater_row else 0,
        artwork_count=int(artwork_row["cnt"]) if artwork_row else 0,
        book_count=regular_books,
        bedtime_count=(
            max(bedtime_books, int(earned_row["bedtime_creates"]) if earned_row else 0)
            + (int(earned_row["bedtime_reads"]) if earned_row else 0)
        ),
        habit_checkins_total=len(habit_date_rows),
        habit_streak_max=compute_max_consecutive_days(habit_dates),
        milestone_count=int(milestone_row["cnt"]) if milestone_row else 0,
        coplay_rounds=int(earned_row["coplay_events"]) if earned_row else 0,
    )


class AchievementStore:
    """SQLite repository managing unlocked achievement stickers and decorative scene boards."""

    def __init__(self, db_path: Path) -> None:
        self._db_path = db_path
        self._db_path.parent.mkdir(parents=True, exist_ok=True)
        enable_sqlite_wal(self._db_path)
        with self._connect() as conn:
            initialize_database(conn)

    def _connect(self) -> AbstractContextManager[sqlite3.Connection]:
        return open_sqlite_connection(self._db_path)

    @staticmethod
    def _require_child(conn: sqlite3.Connection, user_id: str, child_id: str) -> None:
        if not conn.execute(
            "SELECT 1 FROM children WHERE user_id = ? AND id = ?", (user_id, child_id)
        ).fetchone():
            raise KeyError("未找到孩子档案")

    def _sync_and_build_in_conn(
        self,
        conn: sqlite3.Connection,
        user_id: str,
        child_id: str,
        *,
        persist_unlocks: bool = True,
    ) -> StickerAlbumDTO:
        self._require_child(conn, user_id, child_id)
        existing_rows = conn.execute(
            "SELECT badge_id, unlocked_at FROM child_badge_unlocks WHERE user_id = ? AND child_id = ?",
            (user_id, child_id),
        ).fetchall()
        existing_unlocks = {str(r["badge_id"]): str(r["unlocked_at"]) for r in existing_rows}
        metrics = collect_child_metrics(conn, user_id, child_id)
        badges, newly_unlocked = evaluate_badges(metrics, existing_unlocks)
        if persist_unlocks and newly_unlocked:
            now_iso = app_now().isoformat(timespec="seconds")
            for bid in newly_unlocked:
                conn.execute(
                    """INSERT OR IGNORE INTO child_badge_unlocks (user_id, child_id, badge_id, unlocked_at)
                       VALUES (?, ?, ?, ?)""",
                    (user_id, child_id, bid, now_iso),
                )
                existing_unlocks[bid] = now_iso
            badges, _ = evaluate_badges(metrics, existing_unlocks)

        unlocked_ids = {b.id for b in badges if b.unlocked}
        jar_skins = evaluate_jar_skins(metrics, len(unlocked_ids))
        unlocked_skins = {s.id for s in jar_skins if s.unlocked}

        board_row = conn.execute(
            """SELECT active_scene, active_jar_skin, placements_json, updated_at
               FROM child_sticker_boards WHERE user_id = ? AND child_id = ?""",
            (user_id, child_id),
        ).fetchone()
        active_scene: StickerSceneId = "forest"
        active_skin: StarJarSkinId = "honey"
        placements: list[StickerPlacement] = []
        updated_at = ""
        if board_row is not None:
            raw_scene = str(board_row["active_scene"])
            if raw_scene in ALLOWED_SCENES:
                active_scene = cast(StickerSceneId, raw_scene)
            raw_skin = str(board_row["active_jar_skin"])
            if raw_skin in ALLOWED_JAR_SKINS and raw_skin in unlocked_skins:
                active_skin = cast(StarJarSkinId, raw_skin)
            placements = _parse_placements(str(board_row["placements_json"]), unlocked_ids)
            updated_at = str(board_row["updated_at"] or "")

        return StickerAlbumDTO(
            child_id=child_id,
            badges=badges,
            jar_skins=jar_skins,
            unlocked_badge_count=len(unlocked_ids),
            total_badge_count=len(badges),
            newly_unlocked_badge_ids=newly_unlocked,
            active_scene=active_scene,
            active_jar_skin=active_skin,
            placements=placements,
            updated_at=updated_at,
        )

    def get_album(self, user_id: str, child_id: str) -> StickerAlbumDTO:
        with self._connect() as conn:
            album = self._sync_and_build_in_conn(conn, user_id, child_id, persist_unlocks=False)
            if not album.newly_unlocked_badge_ids:
                return album
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            return self._sync_and_build_in_conn(conn, user_id, child_id, persist_unlocks=True)

    def get_active_jar_skins_map(self, user_id: str, child_ids: list[str]) -> dict[str, str]:
        result: dict[str, str] = {cid: "honey" for cid in child_ids}
        if not child_ids:
            return result
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT child_id, active_jar_skin FROM child_sticker_boards WHERE user_id = ?",
                (user_id,),
            ).fetchall()
            for row in rows:
                cid = str(row["child_id"])
                skin = str(row["active_jar_skin"])
                if cid not in result or skin not in ALLOWED_JAR_SKINS or skin == "honey":
                    continue
                metrics = collect_child_metrics(conn, user_id, cid)
                badges, _ = evaluate_badges(metrics, {})
                unlocked_skins = {
                    s.id for s in evaluate_jar_skins(metrics, sum(1 for b in badges if b.unlocked)) if s.unlocked
                }
                if skin in unlocked_skins:
                    result[cid] = skin
        return result

    def save_board(
        self, user_id: str, child_id: str, req: SaveStickerBoardReq
    ) -> StickerAlbumDTO:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            current = self._sync_and_build_in_conn(conn, user_id, child_id)
            unlocked_badges = {b.id for b in current.badges if b.unlocked}
            unlocked_skins = {s.id for s in current.jar_skins if s.unlocked}

            if req.active_jar_skin not in unlocked_skins:
                raise LockedAssetError("该星罐皮肤尚未解锁，快去集星星解锁吧")

            seen_ids: set[str] = set()
            clean_placements: list[StickerPlacement] = []
            for p in req.placements:
                if p.badge_id not in BADGE_BY_ID:
                    raise ValueError(f"未知贴纸标识：{p.badge_id}")
                if p.badge_id not in unlocked_badges:
                    raise LockedAssetError(f"贴纸「{BADGE_BY_ID[p.badge_id].title_zh}」尚未解锁，暂不能摆放")
                if p.id in seen_ids:
                    continue
                seen_ids.add(p.id)
                clean_placements.append(p)

            now_iso = app_now().isoformat(timespec="seconds")
            encoded = json.dumps(
                [item.model_dump() for item in clean_placements],
                ensure_ascii=False,
                separators=(",", ":"),
            )
            conn.execute(
                """INSERT INTO child_sticker_boards
                   (user_id, child_id, active_scene, active_jar_skin, placements_json, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?)
                   ON CONFLICT(user_id, child_id) DO UPDATE SET
                       active_scene = excluded.active_scene,
                       active_jar_skin = excluded.active_jar_skin,
                       placements_json = excluded.placements_json,
                       updated_at = excluded.updated_at""",
                (user_id, child_id, req.active_scene, req.active_jar_skin, encoded, now_iso),
            )
            return self._sync_and_build_in_conn(conn, user_id, child_id)

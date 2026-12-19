"""SQLite store for Tiny Steps (小脚印) milestones with strict media ownership checks."""

from __future__ import annotations

import json
import sqlite3
import uuid
from contextlib import AbstractContextManager
from pathlib import Path

from qinzi_hub.repository.media_store import (
    extract_media_id_from_url,
    validate_owned_media_url_in_conn,
)
from qinzi_hub.repository.schema import initialize_database
from qinzi_hub.repository.sqlite_conn import enable_sqlite_wal, open_sqlite_connection
from qinzi_hub.time_utils import app_now, app_today

from tiny_steps.album_helpers import (
    list_highlight_family_checkins_in_conn,
    parse_media_urls_json,
)
from tiny_steps.assembler import assemble_growth_album as assemble_growth_album
from tiny_steps.domain import (
    ALLOWED_MILESTONE_ICONS,
    MAX_MILESTONE_PHOTOS,
    CreateMilestoneReq,
    GrowthMilestone,
    HighlightFamilyCheckin,
    UpdateMilestoneReq,
    normalize_happened_date,
)


def _row_to_milestone(row: sqlite3.Row) -> GrowthMilestone:
    keys = set(row.keys())
    return GrowthMilestone(
        id=str(row["id"]),
        child_id=str(row["child_id"]),
        category=row["category"],
        title_zh=str(row["title_zh"]),
        note_zh=str(row["note_zh"] or ""),
        happened_date=str(row["happened_date"]),
        icon_key=str(row["icon_key"] or "star"),
        height_cm=row["height_cm"],
        weight_kg=row["weight_kg"],
        media_urls=parse_media_urls_json(row["media_urls_json"]) if "media_urls_json" in keys else [],
        audio_url=str(row["audio_url"] or "") if "audio_url" in keys else "",
        location_zh=str(row["location_zh"] or "") if "location_zh" in keys else "",
        created_at=str(row["created_at"]),
    )


def _validate_media_list(
    conn: sqlite3.Connection, user_id: str, child_id: str, raw_urls: list[str]
) -> list[str]:
    if len(raw_urls) > MAX_MILESTONE_PHOTOS:
        raise ValueError(f"单条记录最多上传 {MAX_MILESTONE_PHOTOS} 张照片")
    verified: list[str] = []
    for url in raw_urls:
        if not url.strip():
            continue
        clean = validate_owned_media_url_in_conn(
            conn, user_id, child_id, url, allowed_kinds=("photo", "sketch")
        )
        if clean and clean not in verified:
            verified.append(clean)
    return verified


def _extract_media_ids(media_urls: list[str], audio_url: str) -> set[str]:
    ids: set[str] = set()
    for url in [*media_urls, audio_url]:
        mid = extract_media_id_from_url(url)
        if mid:
            ids.add(mid)
    return ids


class GrowthMilestoneStore:
    """Tenant-isolated SQLite persistence for parent-recorded growth milestones."""

    def __init__(self, db_path: Path) -> None:
        self._db_path = db_path
        self._db_path.parent.mkdir(parents=True, exist_ok=True)
        enable_sqlite_wal(self._db_path)
        with self._connect() as conn:
            initialize_database(conn)

    def _connect(self) -> AbstractContextManager[sqlite3.Connection]:
        return open_sqlite_connection(self._db_path)

    def list_milestones(self, user_id: str, child_id: str, limit: int = 200) -> list[GrowthMilestone]:
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT * FROM growth_milestones
                WHERE user_id = ? AND child_id = ?
                ORDER BY happened_date DESC, created_at DESC
                LIMIT ?
                """,
                (user_id, child_id, max(1, min(limit, 500))),
            ).fetchall()
            return [_row_to_milestone(r) for r in rows]

    def list_highlight_family_checkins(
        self, user_id: str, child_id: str, limit: int = 120
    ) -> list[HighlightFamilyCheckin]:
        with self._connect() as conn:
            return list_highlight_family_checkins_in_conn(conn, user_id, child_id, limit=limit)

    def create_milestone(
        self, user_id: str, child_id: str, req: CreateMilestoneReq
    ) -> GrowthMilestone:
        happened = normalize_happened_date(req.happened_date, app_today())
        icon = req.icon_key if req.icon_key in ALLOWED_MILESTONE_ICONS else "star"
        now_iso = app_now().isoformat(timespec="seconds")
        milestone_id = f"mls-{uuid.uuid4().hex[:10]}"
        height_cm = round(req.height_cm, 1) if req.height_cm is not None else None
        weight_kg = round(req.weight_kg, 1) if req.weight_kg is not None else None
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            if not conn.execute(
                "SELECT 1 FROM children WHERE user_id = ? AND id = ?", (user_id, child_id)
            ).fetchone():
                raise KeyError("未找到孩子档案")
            verified_photos = _validate_media_list(conn, user_id, child_id, req.media_urls)
            verified_audio = (
                validate_owned_media_url_in_conn(
                    conn, user_id, child_id, req.audio_url, allowed_kinds=("audio",)
                )
                if req.audio_url.strip()
                else ""
            )
            milestone = GrowthMilestone(
                id=milestone_id,
                child_id=child_id,
                category=req.category,
                title_zh=req.title_zh.strip(),
                note_zh=req.note_zh.strip(),
                happened_date=happened,
                icon_key=icon,
                height_cm=height_cm,
                weight_kg=weight_kg,
                media_urls=verified_photos,
                audio_url=verified_audio,
                location_zh=req.location_zh.strip(),
                created_at=now_iso,
            )
            conn.execute(
                """
                INSERT INTO growth_milestones
                (id, user_id, child_id, category, title_zh, note_zh, happened_date,
                 icon_key, height_cm, weight_kg, media_urls_json, audio_url, location_zh, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    milestone.id,
                    user_id,
                    child_id,
                    milestone.category,
                    milestone.title_zh,
                    milestone.note_zh,
                    milestone.happened_date,
                    milestone.icon_key,
                    milestone.height_cm,
                    milestone.weight_kg,
                    json.dumps(milestone.media_urls, ensure_ascii=False),
                    milestone.audio_url,
                    milestone.location_zh,
                    milestone.created_at,
                ),
            )
        return milestone

    def update_milestone(
        self, user_id: str, child_id: str, milestone_id: str, req: UpdateMilestoneReq
    ) -> tuple[GrowthMilestone, list[str]]:
        """Edit an existing milestone and return (updated_record, orphaned_media_ids)."""
        fields = req.model_fields_set
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute(
                "SELECT * FROM growth_milestones WHERE user_id = ? AND child_id = ? AND id = ?",
                (user_id, child_id, milestone_id),
            ).fetchone()
            if row is None:
                raise KeyError("未找到该成长记录")
            existing = _row_to_milestone(row)

            category = req.category if ("category" in fields and req.category is not None) else existing.category
            title_zh = (
                req.title_zh.strip()
                if ("title_zh" in fields and req.title_zh is not None)
                else existing.title_zh
            )
            note_zh = (req.note_zh or "").strip() if "note_zh" in fields else existing.note_zh
            happened_date = (
                normalize_happened_date(req.happened_date, app_today())
                if "happened_date" in fields
                else existing.happened_date
            )
            icon_key = (
                (req.icon_key if req.icon_key in ALLOWED_MILESTONE_ICONS else "star")
                if ("icon_key" in fields and req.icon_key is not None)
                else existing.icon_key
            )
            height_cm = (
                (round(req.height_cm, 1) if req.height_cm is not None else None)
                if "height_cm" in fields
                else existing.height_cm
            )
            weight_kg = (
                (round(req.weight_kg, 1) if req.weight_kg is not None else None)
                if "weight_kg" in fields
                else existing.weight_kg
            )
            location_zh = (req.location_zh or "").strip() if "location_zh" in fields else existing.location_zh
            media_urls = (
                _validate_media_list(conn, user_id, child_id, req.media_urls or [])
                if "media_urls" in fields
                else existing.media_urls
            )
            audio_url = (
                (
                    validate_owned_media_url_in_conn(
                        conn, user_id, child_id, req.audio_url or "", allowed_kinds=("audio",)
                    )
                    if (req.audio_url or "").strip()
                    else ""
                )
                if "audio_url" in fields
                else existing.audio_url
            )
            updated_row = conn.execute(
                """
                UPDATE growth_milestones
                SET category = ?, title_zh = ?, note_zh = ?, happened_date = ?,
                    icon_key = ?, height_cm = ?, weight_kg = ?,
                    media_urls_json = ?, audio_url = ?, location_zh = ?
                WHERE user_id = ? AND child_id = ? AND id = ?
                RETURNING *
                """,
                (
                    category,
                    title_zh,
                    note_zh,
                    happened_date,
                    icon_key,
                    height_cm,
                    weight_kg,
                    json.dumps(media_urls, ensure_ascii=False),
                    audio_url,
                    location_zh,
                    user_id,
                    child_id,
                    milestone_id,
                ),
            ).fetchone()
            old_ids = _extract_media_ids(existing.media_urls, existing.audio_url)
            new_ids = _extract_media_ids(media_urls, audio_url)
            removed_ids = (
                []
                if milestone_id.startswith(("mls-fm-", "mls-out-"))
                else sorted(old_ids - new_ids)
            )
            return _row_to_milestone(updated_row), removed_ids

    def delete_milestone(self, user_id: str, child_id: str, milestone_id: str) -> bool:
        deleted, _ = self.delete_milestone_with_media(user_id, child_id, milestone_id)
        return deleted

    def delete_milestone_with_media(
        self, user_id: str, child_id: str, milestone_id: str
    ) -> tuple[bool, list[str]]:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute(
                """DELETE FROM growth_milestones
                   WHERE user_id = ? AND child_id = ? AND id = ?
                   RETURNING *""",
                (user_id, child_id, milestone_id),
            ).fetchone()
            if row is None:
                return False, []
            removed = _row_to_milestone(row)
            if milestone_id.startswith(("mls-fm-", "mls-out-")):
                return True, []
            return True, sorted(_extract_media_ids(removed.media_urls, removed.audio_url))

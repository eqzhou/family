"""Tenant-scoped SQLite repository for Continue Learning pointers and active mission snapshots."""

from __future__ import annotations

import json
import sqlite3
from contextlib import AbstractContextManager
from datetime import timedelta
from pathlib import Path
from typing import cast

from qinzi_hub.domain.progress import (
    ALLOWED_STUDIO_IDS,
    ChildResumeBundle,
    ResumeState,
    StudioId,
    default_studio_title,
    extract_theater_completed_shows,
    merge_theater_completed_shows,
    sanitize_cursor,
)
from qinzi_hub.repository.schema import initialize_database
from qinzi_hub.repository.sqlite_conn import enable_sqlite_wal, open_sqlite_connection
from qinzi_hub.time_utils import app_now, app_today


class ProgressRepository:
    """Tenant-isolated persistence for studio resume cursors and interrupted mission sessions."""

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

    @staticmethod
    def _row_to_resume(row: sqlite3.Row) -> ResumeState:
        raw_cursor = json.loads(str(row["cursor_json"] or "{}"))
        cursor = raw_cursor if isinstance(raw_cursor, dict) else {}
        return ResumeState(
            child_id=str(row["child_id"]),
            studio=cast(StudioId, str(row["studio"])),
            title_zh=str(row["title_zh"]),
            subtitle_zh=str(row["subtitle_zh"]),
            cursor=cursor,
            updated_at=str(row["updated_at"]),
        )

    def upsert_resume_state(
        self,
        user_id: str,
        child_id: str,
        *,
        studio: str,
        title_zh: str = "",
        subtitle_zh: str = "",
        cursor: dict[str, object] | None = None,
    ) -> ResumeState:
        if studio not in ALLOWED_STUDIO_IDS:
            raise ValueError(f"未知工坊标识: {studio}")
        cleaned_cursor = sanitize_cursor(cursor)
        clean_title = title_zh.strip()[:60] or default_studio_title(studio)
        clean_subtitle = subtitle_zh.strip()[:120]
        now_iso = app_now().isoformat(timespec="seconds")
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            self._require_child(conn, user_id, child_id)
            if studio == "forest_theater":
                existing = conn.execute(
                    """SELECT cursor_json FROM learning_resume_state
                       WHERE user_id = ? AND child_id = ? AND studio = 'forest_theater'""",
                    (user_id, child_id),
                ).fetchone()
                if existing is not None:
                    prev = json.loads(str(existing["cursor_json"] or "{}"))
                    if isinstance(prev, dict):
                        cleaned_cursor = merge_theater_completed_shows(prev, cleaned_cursor)
            cursor_json = json.dumps(cleaned_cursor, ensure_ascii=False, separators=(",", ":"))
            row = conn.execute(
                """INSERT INTO learning_resume_state
                   (user_id, child_id, studio, title_zh, subtitle_zh, cursor_json, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?)
                   ON CONFLICT(user_id, child_id, studio) DO UPDATE SET
                       title_zh = excluded.title_zh,
                       subtitle_zh = excluded.subtitle_zh,
                       cursor_json = excluded.cursor_json,
                       updated_at = excluded.updated_at
                   RETURNING *""",
                (user_id, child_id, studio, clean_title, clean_subtitle, cursor_json, now_iso),
            ).fetchone()
            return self._row_to_resume(row)

    def get_child_resume_bundle(self, user_id: str, child_id: str) -> ChildResumeBundle:
        with self._connect() as conn:
            self._require_child(conn, user_id, child_id)
            rows = conn.execute(
                """SELECT * FROM learning_resume_state
                   WHERE user_id = ? AND child_id = ?
                   ORDER BY updated_at DESC""",
                (user_id, child_id),
            ).fetchall()
            items = [self._row_to_resume(r) for r in rows if str(r["studio"]) in ALLOWED_STUDIO_IDS]
            by_studio = {item.studio: item for item in items}
            return ChildResumeBundle(
                child_id=child_id,
                latest=items[0] if items else None,
                by_studio=by_studio,
                theater_completed_shows=extract_theater_completed_shows(by_studio),
            )

    def get_latest_resume_map(
        self, user_id: str, child_ids: list[str]
    ) -> dict[str, ResumeState | None]:
        result: dict[str, ResumeState | None] = {cid: None for cid in child_ids}
        if not child_ids:
            return result
        with self._connect() as conn:
            rows = conn.execute(
                """SELECT * FROM learning_resume_state
                   WHERE user_id = ?
                   ORDER BY updated_at DESC""",
                (user_id,),
            ).fetchall()
            for row in rows:
                cid = str(row["child_id"])
                studio = str(row["studio"])
                if cid in result and result[cid] is None and studio in ALLOWED_STUDIO_IDS:
                    result[cid] = self._row_to_resume(row)
            return result

    def save_active_mission(
        self,
        user_id: str,
        child_id: str,
        *,
        session_id: str,
        track: str,
        session_date: str,
        payload_json: str,
        current_step_idx: int,
        completed: bool = False,
    ) -> None:
        now_iso = app_now().isoformat(timespec="seconds")
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            self._require_child(conn, user_id, child_id)
            conn.execute(
                """INSERT INTO active_missions
                   (session_id, user_id, child_id, track, session_date,
                    payload_json, current_step_idx, completed, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                   ON CONFLICT(session_id) DO UPDATE SET
                       payload_json = excluded.payload_json,
                       current_step_idx = excluded.current_step_idx,
                       completed = excluded.completed,
                       updated_at = excluded.updated_at
                   WHERE active_missions.user_id = excluded.user_id
                     AND active_missions.child_id = excluded.child_id""",
                (
                    session_id,
                    user_id,
                    child_id,
                    track,
                    session_date,
                    payload_json,
                    max(0, current_step_idx),
                    int(completed),
                    now_iso,
                ),
            )
            cutoff = (app_today() - timedelta(days=30)).isoformat()
            conn.execute(
                """DELETE FROM active_missions
                   WHERE user_id = ? AND child_id = ? AND session_date < ?""",
                (user_id, child_id, cutoff),
            )

    def load_active_mission(
        self, user_id: str, child_id: str, *, track: str, session_date: str
    ) -> tuple[str, str, int] | None:
        with self._connect() as conn:
            self._require_child(conn, user_id, child_id)
            row = conn.execute(
                """SELECT session_id, payload_json, current_step_idx
                   FROM active_missions
                   WHERE user_id = ? AND child_id = ? AND track = ?
                     AND session_date = ? AND completed = 0
                   ORDER BY updated_at DESC
                   LIMIT 1""",
                (user_id, child_id, track, session_date),
            ).fetchone()
            if row is None:
                return None
            return str(row["session_id"]), str(row["payload_json"]), int(row["current_step_idx"])

    def load_mission_by_id(
        self, user_id: str, session_id: str
    ) -> tuple[str, str, int, bool] | None:
        with self._connect() as conn:
            row = conn.execute(
                """SELECT child_id, payload_json, current_step_idx, completed
                   FROM active_missions
                   WHERE user_id = ? AND session_id = ?""",
                (user_id, session_id),
            ).fetchone()
            if row is None:
                return None
            return (
                str(row["child_id"]),
                str(row["payload_json"]),
                int(row["current_step_idx"]),
                bool(row["completed"]),
            )

    def clear_active_missions(
        self, user_id: str, child_id: str, *, track: str | None = None
    ) -> int:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            if track is not None:
                cur = conn.execute(
                    """UPDATE active_missions SET completed = 1
                       WHERE user_id = ? AND child_id = ? AND track = ? AND completed = 0""",
                    (user_id, child_id, track),
                )
            else:
                cur = conn.execute(
                    """UPDATE active_missions SET completed = 1
                       WHERE user_id = ? AND child_id = ? AND completed = 0""",
                    (user_id, child_id),
                )
            return int(cur.rowcount or 0)

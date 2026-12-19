"""SQLite persistence for per-child bedtime preferences and series continuity memory."""

from __future__ import annotations

import json
import sqlite3
from contextlib import AbstractContextManager
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field
from qinzi_hub.repository.schema import initialize_database
from qinzi_hub.repository.sqlite_conn import enable_sqlite_wal, open_sqlite_connection
from qinzi_hub.time_utils import app_now

ParentVoiceMode = Literal["before", "after", "both", "off"]


class BedtimePreferences(BaseModel):
    """Per-child bedtime ritual settings including parent voice note and series memories."""

    child_id: str
    parent_voice_media_id: str = ""
    parent_voice_url: str = ""
    play_parent_voice_mode: ParentVoiceMode = "both"
    series_memory: dict[str, str] = Field(default_factory=dict)


class BedtimeMemoryStore:
    """Tenant-scoped store for bedtime series memory summaries and parent voice bindings."""

    def __init__(self, db_path: Path) -> None:
        self._db_path = db_path
        self._db_path.parent.mkdir(parents=True, exist_ok=True)
        enable_sqlite_wal(self._db_path)
        with self._connect() as conn:
            initialize_database(conn)

    def _connect(self) -> AbstractContextManager[sqlite3.Connection]:
        return open_sqlite_connection(self._db_path)

    @staticmethod
    def _parse_memory(raw_json: str) -> dict[str, str]:
        try:
            loaded = json.loads(raw_json or "{}")
        except ValueError:
            return {}
        if not isinstance(loaded, dict):
            return {}
        return {
            str(k): str(v)[:320]
            for k, v in loaded.items()
            if isinstance(k, str) and isinstance(v, str) and v.strip()
        }

    def get_preferences(self, user_id: str, child_id: str) -> BedtimePreferences:
        with self._connect() as conn:
            row = conn.execute(
                """
                SELECT parent_voice_media_id, play_parent_voice_mode, series_memory_json
                FROM bedtime_preferences
                WHERE user_id = ? AND child_id = ?
                """,
                (user_id, child_id),
            ).fetchone()
        if row is None:
            return BedtimePreferences(child_id=child_id)
        media_id = str(row["parent_voice_media_id"] or "")
        mode = str(row["play_parent_voice_mode"] or "both")
        safe_mode: ParentVoiceMode = (
            mode if mode in ("before", "after", "both", "off") else "both"  # type: ignore[assignment]
        )
        return BedtimePreferences(
            child_id=child_id,
            parent_voice_media_id=media_id,
            parent_voice_url=f"/api/media/{media_id}" if media_id else "",
            play_parent_voice_mode=safe_mode,
            series_memory=self._parse_memory(str(row["series_memory_json"] or "{}")),
        )

    def update_parent_voice_with_previous(
        self,
        user_id: str,
        child_id: str,
        *,
        parent_voice_media_id: str | None = None,
        play_parent_voice_mode: ParentVoiceMode | None = None,
        verify_audio_media: bool = False,
    ) -> tuple[BedtimePreferences, str]:
        """Atomically verify & swap parent voice media id, returning ``(prefs, prev_media_id)``."""
        now_iso = app_now().isoformat(timespec="seconds")
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            if not conn.execute(
                "SELECT 1 FROM children WHERE user_id = ? AND id = ?",
                (user_id, child_id),
            ).fetchone():
                raise KeyError("未找到孩子档案")
            if verify_audio_media and parent_voice_media_id is not None and parent_voice_media_id.strip():
                found = conn.execute(
                    """SELECT 1 FROM family_media
                       WHERE user_id = ? AND child_id = ? AND id = ? AND kind = 'audio'""",
                    (user_id, child_id, parent_voice_media_id.strip()),
                ).fetchone()
                if found is None:
                    raise FileNotFoundError("未找到有效的家长晚安录音")
            existing = conn.execute(
                """
                SELECT parent_voice_media_id, play_parent_voice_mode, series_memory_json
                FROM bedtime_preferences WHERE user_id = ? AND child_id = ?
                """,
                (user_id, child_id),
            ).fetchone()
            cur_media = str(existing["parent_voice_media_id"]) if existing else ""
            cur_mode = str(existing["play_parent_voice_mode"]) if existing else "both"
            cur_mem = str(existing["series_memory_json"]) if existing else "{}"
            next_media = cur_media if parent_voice_media_id is None else parent_voice_media_id.strip()
            next_mode = cur_mode if play_parent_voice_mode is None else play_parent_voice_mode
            conn.execute(
                """
                INSERT INTO bedtime_preferences
                (user_id, child_id, parent_voice_media_id, play_parent_voice_mode, series_memory_json, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(user_id, child_id) DO UPDATE SET
                    parent_voice_media_id = excluded.parent_voice_media_id,
                    play_parent_voice_mode = excluded.play_parent_voice_mode,
                    updated_at = excluded.updated_at
                """,
                (user_id, child_id, next_media, next_mode, cur_mem, now_iso),
            )
            safe_mode: ParentVoiceMode = (
                next_mode if next_mode in ("before", "after", "both", "off") else "both"  # type: ignore[assignment]
            )
            prefs = BedtimePreferences(
                child_id=child_id,
                parent_voice_media_id=next_media,
                parent_voice_url=f"/api/media/{next_media}" if next_media else "",
                play_parent_voice_mode=safe_mode,
                series_memory=self._parse_memory(cur_mem),
            )
            return prefs, cur_media

    def update_parent_voice(
        self,
        user_id: str,
        child_id: str,
        *,
        parent_voice_media_id: str | None = None,
        play_parent_voice_mode: ParentVoiceMode | None = None,
    ) -> BedtimePreferences:
        prefs, _ = self.update_parent_voice_with_previous(
            user_id,
            child_id,
            parent_voice_media_id=parent_voice_media_id,
            play_parent_voice_mode=play_parent_voice_mode,
        )
        return prefs

    def record_series_memory(
        self, user_id: str, child_id: str, series_key: str, summary_zh: str
    ) -> None:
        clean_key = series_key.strip()[:48]
        clean_summary = " ".join(summary_zh.strip().split())[:280]
        if not clean_key or not clean_summary:
            return
        now_iso = app_now().isoformat(timespec="seconds")
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            if not conn.execute(
                "SELECT 1 FROM children WHERE user_id = ? AND id = ?",
                (user_id, child_id),
            ).fetchone():
                raise KeyError("未找到孩子档案")
            existing = conn.execute(
                """
                SELECT parent_voice_media_id, play_parent_voice_mode, series_memory_json
                FROM bedtime_preferences WHERE user_id = ? AND child_id = ?
                """,
                (user_id, child_id),
            ).fetchone()
            memory = self._parse_memory(str(existing["series_memory_json"]) if existing else "{}")
            memory[clean_key] = clean_summary
            cur_media = str(existing["parent_voice_media_id"]) if existing else ""
            cur_mode = str(existing["play_parent_voice_mode"]) if existing else "both"
            conn.execute(
                """
                INSERT INTO bedtime_preferences
                (user_id, child_id, parent_voice_media_id, play_parent_voice_mode, series_memory_json, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                ON CONFLICT(user_id, child_id) DO UPDATE SET
                    series_memory_json = excluded.series_memory_json,
                    updated_at = excluded.updated_at
                """,
                (
                    user_id,
                    child_id,
                    cur_media,
                    cur_mode,
                    json.dumps(memory, ensure_ascii=False),
                    now_iso,
                ),
            )

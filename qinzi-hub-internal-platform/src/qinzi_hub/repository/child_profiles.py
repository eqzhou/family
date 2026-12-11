"""Tenant child profile persistence and transactional cascade deletion."""

from __future__ import annotations

import json
import sqlite3
from contextlib import AbstractContextManager
from pathlib import Path
from typing import Literal

from qinzi_hub.domain.auth import generate_child_id
from qinzi_hub.domain.models import AgeInteractionMode, ChildProfile, IllustratedStorybook
from qinzi_hub.repository.schema import CHILD_OWNED_TABLES
from qinzi_hub.repository.sqlite_conn import open_sqlite_connection
from qinzi_hub.safety.session_auth import format_utc_iso, utc_now


class ChildProfiles:
    _db_path: Path

    def _connect(self) -> AbstractContextManager[sqlite3.Connection]:
        return open_sqlite_connection(self._db_path)

    @staticmethod
    def _require_child(conn: sqlite3.Connection, user_id: str, child_id: str) -> None:
        if not conn.execute(
            "SELECT 1 FROM children WHERE user_id = ? AND id = ?", (user_id, child_id)
        ).fetchone():
            raise KeyError("未找到孩子档案")

    @staticmethod
    def _row_to_child(row: sqlite3.Row) -> ChildProfile:
        return ChildProfile(
            id=row["id"],
            display_name=row["display_name"],
            age_years=row["age_years"],
            mode=row["mode"],
            avatar_emoji=row["avatar_emoji"],
            interests=json.loads(row["interests_json"]),
            math_stage=row["math_stage"],
            english_stage=row["english_stage"],
            daily_limit_seconds=row["daily_limit_seconds"],
        )

    def list_children(self, user_id: str) -> list[ChildProfile]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM children WHERE user_id = ? ORDER BY age_years DESC", (user_id,)
            ).fetchall()
            return [self._row_to_child(r) for r in rows]

    def get_child(self, user_id: str, child_id: str) -> ChildProfile:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM children WHERE user_id = ? AND id = ?",
                (
                    user_id,
                    child_id,
                ),
            ).fetchone()
            if row is None:
                raise KeyError("未找到孩子档案")
            return self._row_to_child(row)

    def update_child_preferences(
        self,
        user_id: str,
        child_id: str,
        *,
        display_name: str | None = None,
        age_years: float | None = None,
        avatar_emoji: str | None = None,
        mode: AgeInteractionMode | None = None,
        interests: list[str] | None = None,
        daily_limit_seconds: int | None = None,
        math_stage: str | None = None,
        english_stage: str | None = None,
    ) -> ChildProfile:
        with self._connect() as conn:
            row = conn.execute(
                """
                UPDATE children
                SET age_years = COALESCE(?, age_years), avatar_emoji = COALESCE(?, avatar_emoji),
                    display_name = COALESCE(?, display_name), mode = COALESCE(?, mode),
                    interests_json = COALESCE(?, interests_json),
                    daily_limit_seconds = COALESCE(?, daily_limit_seconds),
                    math_stage = COALESCE(?, math_stage), english_stage = COALESCE(?, english_stage)
                WHERE user_id = ? AND id = ? RETURNING *
                """,
                (
                    age_years,
                    avatar_emoji,
                    (display_name or "").strip() or None,
                    mode,
                    json.dumps(interests, ensure_ascii=False) if interests is not None else None,
                    daily_limit_seconds,
                    math_stage,
                    english_stage,
                    user_id,
                    child_id,
                ),
            ).fetchone()
            if row is None:
                raise KeyError("未找到孩子档案")
            return self._row_to_child(row)

    def create_child(
        self,
        user_id: str,
        *,
        display_name: str,
        age_years: float,
        mode: AgeInteractionMode,
        avatar_emoji: str = "🌟",
        interests: list[str] | None = None,
        math_stage: Literal["M0", "M1", "M2", "M3"] = "M0",
        english_stage: Literal["E0", "E1", "E2", "E3"] = "E0",
        daily_limit_seconds: int = 0,
    ) -> ChildProfile:
        child = ChildProfile(
            id=generate_child_id(),
            display_name=display_name.strip(),
            age_years=age_years,
            mode=mode,
            avatar_emoji=avatar_emoji,
            interests=interests or [],
            math_stage=math_stage,
            english_stage=english_stage,
            daily_limit_seconds=daily_limit_seconds,
        )
        with self._connect() as conn:
            conn.execute(
                """INSERT INTO children
                (user_id,id,display_name,age_years,mode,avatar_emoji,interests_json,
                 math_stage,english_stage,daily_limit_seconds,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    user_id,
                    child.id,
                    child.display_name,
                    child.age_years,
                    child.mode,
                    child.avatar_emoji,
                    json.dumps(child.interests, ensure_ascii=False),
                    child.math_stage,
                    child.english_stage,
                    child.daily_limit_seconds,
                    format_utc_iso(utc_now()),
                ),
            )
        return child

    def delete_child(self, user_id: str, child_id: str) -> list[str]:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            if not conn.execute(
                "SELECT 1 FROM children WHERE user_id = ? AND id = ?", (user_id, child_id)
            ).fetchone():
                raise KeyError("未找到孩子档案")
            urls = []
            for row in conn.execute(
                "SELECT image_url, sketch_url FROM stickers WHERE user_id = ? AND child_id = ?",
                (user_id, child_id),
            ):
                urls.extend(url for url in row if url)
            for row in conn.execute(
                "SELECT payload_json FROM storybooks WHERE user_id = ? AND child_id = ?",
                (user_id, child_id),
            ):
                book = IllustratedStorybook.model_validate_json(row[0])
                urls.extend(page.image_url for page in book.pages if page.image_url)
            for table in CHILD_OWNED_TABLES:
                key = "id" if table == "children" else "child_id"
                conn.execute(
                    f"DELETE FROM {table} WHERE user_id = ? AND {key} = ?", (user_id, child_id)
                )
            return urls

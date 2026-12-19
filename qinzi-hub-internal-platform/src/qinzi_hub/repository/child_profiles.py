"""Tenant child profile persistence and transactional cascade deletion."""

from __future__ import annotations

import json
import logging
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
    def _parse_hidden_studios(raw: object) -> list[str]:
        if not isinstance(raw, str) or not raw.strip():
            return []
        try:
            parsed = json.loads(raw)
        except (ValueError, TypeError):
            return []
        if not isinstance(parsed, list):
            return []
        return [str(item) for item in parsed if isinstance(item, str) and item.strip()]

    @classmethod
    def _row_to_child(cls, row: sqlite3.Row) -> ChildProfile:
        keys = set(row.keys())
        bedtime_raw = row["bedtime_hour"] if "bedtime_hour" in keys else 21
        try:
            bedtime_hour = int(bedtime_raw) if bedtime_raw is not None else 21
        except (TypeError, ValueError):
            bedtime_hour = 21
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
            birth_date=str(row["birth_date"] or "") if "birth_date" in keys else "",
            gender=str(row["gender"] or "") if "gender" in keys else "",
            hidden_studios=(
                cls._parse_hidden_studios(row["hidden_studios_json"])
                if "hidden_studios_json" in keys
                else []
            ),
            bedtime_hour=max(18, min(23, bedtime_hour)),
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
        birth_date: str | None = None,
        gender: str | None = None,
        hidden_studios: list[str] | None = None,
        bedtime_hour: int | None = None,
    ) -> ChildProfile:
        updates: list[str] = []
        params: list[object] = []
        if age_years is not None:
            updates.append("age_years = ?")
            params.append(age_years)
        if avatar_emoji is not None:
            updates.append("avatar_emoji = ?")
            params.append(avatar_emoji)
        cleaned_name = (display_name or "").strip() if display_name is not None else ""
        if cleaned_name:
            updates.append("display_name = ?")
            params.append(cleaned_name)
        if mode is not None:
            updates.append("mode = ?")
            params.append(mode)
        if interests is not None:
            updates.append("interests_json = ?")
            params.append(json.dumps(interests, ensure_ascii=False))
        if daily_limit_seconds is not None:
            updates.append("daily_limit_seconds = ?")
            params.append(daily_limit_seconds)
        if math_stage is not None:
            updates.append("math_stage = ?")
            params.append(math_stage)
        if english_stage is not None:
            updates.append("english_stage = ?")
            params.append(english_stage)
        if birth_date is not None:
            updates.append("birth_date = ?")
            params.append(birth_date.strip())
        if gender is not None:
            updates.append("gender = ?")
            params.append(gender.strip())
        if hidden_studios is not None:
            cleaned_hidden = list(dict.fromkeys(s.strip() for s in hidden_studios if s.strip()))
            updates.append("hidden_studios_json = ?")
            params.append(json.dumps(cleaned_hidden, ensure_ascii=False))
        if bedtime_hour is not None:
            updates.append("bedtime_hour = ?")
            params.append(max(18, min(23, int(bedtime_hour))))

        with self._connect() as conn:
            if not updates:
                row = conn.execute(
                    "SELECT * FROM children WHERE user_id = ? AND id = ?",
                    (user_id, child_id),
                ).fetchone()
            else:
                params.extend([user_id, child_id])
                row = conn.execute(
                    f"UPDATE children SET {', '.join(updates)} WHERE user_id = ? AND id = ? RETURNING *",
                    tuple(params),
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
        birth_date: str = "",
        gender: str = "",
        hidden_studios: list[str] | None = None,
        bedtime_hour: int = 21,
    ) -> ChildProfile:
        cleaned_hidden = list(dict.fromkeys(s.strip() for s in (hidden_studios or []) if s.strip()))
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
            birth_date=birth_date.strip(),
            gender=gender.strip(),
            hidden_studios=cleaned_hidden,
            bedtime_hour=max(18, min(23, int(bedtime_hour))),
        )
        with self._connect() as conn:
            conn.execute(
                """INSERT INTO children
                (user_id,id,display_name,age_years,mode,avatar_emoji,interests_json,
                 math_stage,english_stage,daily_limit_seconds,created_at,
                 birth_date,gender,hidden_studios_json,bedtime_hour)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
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
                    child.birth_date,
                    child.gender,
                    json.dumps(child.hidden_studios, ensure_ascii=False),
                    child.bedtime_hour,
                ),
            )
        return child

    def delete_child(self, user_id: str, child_id: str) -> list[str]:
        urls, _ = self.delete_child_with_media(user_id, child_id)
        return urls

    def delete_child_with_media(self, user_id: str, child_id: str) -> tuple[list[str], list[str]]:
        from qinzi_hub.repository.media_checks import find_referenced_media_ids_in_conn

        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            if not conn.execute(
                "SELECT 1 FROM children WHERE user_id = ? AND id = ?", (user_id, child_id)
            ).fetchone():
                raise KeyError("未找到孩子档案")
            urls: list[str] = []
            for row in conn.execute(
                "SELECT image_url, sketch_url FROM stickers WHERE user_id = ? AND child_id = ?",
                (user_id, child_id),
            ):
                urls.extend(url for url in row if url)
            for row in conn.execute(
                "SELECT payload_json FROM storybooks WHERE user_id = ? AND child_id = ?",
                (user_id, child_id),
            ):
                try:
                    book = IllustratedStorybook.model_validate_json(row[0])
                    urls.extend(page.image_url for page in book.pages if page.image_url)
                except ValueError:
                    logging.getLogger(__name__).warning(
                        "Skipping corrupted storybook payload during delete_child", exc_info=True
                    )
            tables = {
                str(r[0])
                for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
            }
            if "outing_plans" in tables:
                for row in conn.execute(
                    "SELECT id, participant_child_ids_json FROM outing_plans WHERE user_id = ?",
                    (user_id,),
                ).fetchall():
                    try:
                        parsed = json.loads(str(row[1] or "[]"))
                    except ValueError:
                        continue
                    if isinstance(parsed, list) and child_id in parsed:
                        remaining = [cid for cid in parsed if cid != child_id]
                        conn.execute(
                            "UPDATE outing_plans SET participant_child_ids_json = ? WHERE user_id = ? AND id = ?",
                            (json.dumps(remaining, ensure_ascii=False), user_id, str(row[0])),
                        )
            media_rel_paths_to_delete: list[str] = []
            if "family_media" in tables:
                media_rows = conn.execute(
                    "SELECT id, rel_path FROM family_media WHERE user_id = ? AND child_id = ?",
                    (user_id, child_id),
                ).fetchall()
                mids = [str(r[0]) for r in media_rows]
                still_shared = find_referenced_media_ids_in_conn(
                    conn, user_id, mids, exclude_child_id=child_id
                )
                for row in media_rows:
                    mid, rel_path = str(row[0]), str(row[1])
                    if mid not in still_shared:
                        media_rel_paths_to_delete.append(rel_path)
                        conn.execute(
                            "DELETE FROM family_media WHERE user_id = ? AND id = ?",
                            (user_id, mid),
                        )
            if "coplay_rounds" in tables:
                conn.execute(
                    "DELETE FROM coplay_rounds WHERE user_id = ? AND (teacher_id = ? OR learner_id = ?)",
                    (user_id, child_id, child_id),
                )
            for table in CHILD_OWNED_TABLES:
                if table == "family_media":
                    continue
                key = "id" if table == "children" else "child_id"
                conn.execute(
                    f"DELETE FROM {table} WHERE user_id = ? AND {key} = ?", (user_id, child_id)
                )
            return urls, media_rel_paths_to_delete

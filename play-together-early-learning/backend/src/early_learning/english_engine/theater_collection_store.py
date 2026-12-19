"""SQLite persistence repository for Forest Theater medals, props & playbill cards."""

from __future__ import annotations

import json
import sqlite3
from contextlib import AbstractContextManager
from pathlib import Path

from pydantic import BaseModel, Field
from qinzi_hub.repository.schema import initialize_database
from qinzi_hub.repository.sqlite_conn import enable_sqlite_wal, open_sqlite_connection
from qinzi_hub.time_utils import app_now


class TheaterPlaybillCard(BaseModel):
    """Saved memory card from a completed 3-act theater show."""

    show_id: str
    title_zh: str
    badge_zh: str
    props: list[str] = Field(default_factory=list)
    played_at: str
    role_swap: bool = False
    choices_summary: list[str] = Field(default_factory=list)


class TheaterCollectionDTO(BaseModel):
    """Child's persistent theater trophy cabinet snapshot."""

    completed_show_ids: list[str] = Field(default_factory=list)
    unlocked_badges: list[dict[str, str]] = Field(default_factory=list)
    collected_props: list[str] = Field(default_factory=list)
    total_plays: int = 0
    role_swap_count: int = 0
    recent_playbills: list[TheaterPlaybillCard] = Field(default_factory=list)


def _utc_now() -> str:
    return app_now().isoformat(timespec="seconds")


def _safe_str_list(raw: str) -> list[str]:
    try:
        parsed = json.loads(raw)
        return [str(x) for x in parsed] if isinstance(parsed, list) else []
    except (ValueError, TypeError):
        return []


def _safe_playbills(raw: str) -> list[dict[str, object]]:
    try:
        parsed = json.loads(raw)
        return [x for x in parsed if isinstance(x, dict)] if isinstance(parsed, list) else []
    except (ValueError, TypeError):
        return []


class TheaterCollectionStore:
    """Tenant-isolated SQLite store for theater badges, props & playbill cards."""

    def __init__(self, db_path: Path) -> None:
        self._db_path = db_path
        self._db_path.parent.mkdir(parents=True, exist_ok=True)
        enable_sqlite_wal(self._db_path)
        with self._connect() as conn:
            initialize_database(conn)

    def _connect(self) -> AbstractContextManager[sqlite3.Connection]:
        return open_sqlite_connection(self._db_path)

    def record_completion(
        self,
        *,
        user_id: str,
        child_id: str,
        show_id: str,
        title_zh: str,
        badge_zh: str,
        props: list[str],
        choices_summary: list[str],
        role_swap: bool = False,
    ) -> TheaterCollectionDTO:
        now = _utc_now()
        clean_props = list(dict.fromkeys([p for p in props if p]))[:16]
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            if not conn.execute(
                "SELECT 1 FROM children WHERE user_id = ? AND id = ?", (user_id, child_id)
            ).fetchone():
                raise KeyError("未找到孩子档案")
            row = conn.execute(
                """
                SELECT props_json, playbills_json, play_count, role_swap_completed
                FROM theater_collections
                WHERE user_id = ? AND child_id = ? AND show_id = ?
                """,
                (user_id, child_id, show_id),
            ).fetchone()
            existing_props = _safe_str_list(row["props_json"]) if row else []
            existing_bills = _safe_playbills(row["playbills_json"]) if row else []
            merged_props = list(dict.fromkeys([*existing_props, *clean_props]))[:24]
            new_bill = TheaterPlaybillCard(
                show_id=show_id,
                title_zh=title_zh[:40],
                badge_zh=badge_zh[:40],
                props=clean_props[:6],
                played_at=now,
                role_swap=role_swap,
                choices_summary=[c[:60] for c in choices_summary[-4:]],
            ).model_dump()
            merged_bills = [new_bill, *existing_bills][:6]
            play_count = (int(row["play_count"]) if row else 0) + 1
            swap_done = 1 if (role_swap or (row and int(row["role_swap_completed"]))) else 0
            conn.execute(
                """
                INSERT INTO theater_collections (
                    user_id, child_id, show_id, badge_zh, props_json, playbills_json,
                    play_count, role_swap_completed, last_played_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(user_id, child_id, show_id) DO UPDATE SET
                    badge_zh = excluded.badge_zh,
                    props_json = excluded.props_json,
                    playbills_json = excluded.playbills_json,
                    play_count = excluded.play_count,
                    role_swap_completed = excluded.role_swap_completed,
                    last_played_at = excluded.last_played_at
                """,
                (
                    user_id,
                    child_id,
                    show_id,
                    badge_zh[:40],
                    json.dumps(merged_props, ensure_ascii=False),
                    json.dumps(merged_bills, ensure_ascii=False),
                    play_count,
                    swap_done,
                    now,
                ),
            )
        return self.get_collection(user_id, child_id)

    def get_collection(self, user_id: str, child_id: str) -> TheaterCollectionDTO:
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT show_id, badge_zh, props_json, playbills_json, play_count,
                       role_swap_completed, last_played_at
                FROM theater_collections
                WHERE user_id = ? AND child_id = ?
                ORDER BY last_played_at DESC
                """,
                (user_id, child_id),
            ).fetchall()
        completed_ids: list[str] = []
        badges: list[dict[str, str]] = []
        all_props: list[str] = []
        playbills: list[TheaterPlaybillCard] = []
        total_plays = 0
        swap_count = 0
        for row in rows:
            sid = str(row["show_id"])
            completed_ids.append(sid)
            if row["badge_zh"]:
                badges.append(
                    {
                        "show_id": sid,
                        "badge_zh": str(row["badge_zh"]),
                        "play_count": str(int(row["play_count"])),
                    }
                )
            for prop in _safe_str_list(str(row["props_json"])):
                if prop not in all_props:
                    all_props.append(prop)
            total_plays += int(row["play_count"])
            if int(row["role_swap_completed"]):
                swap_count += 1
            for bill_dict in _safe_playbills(str(row["playbills_json"])):
                try:
                    playbills.append(TheaterPlaybillCard.model_validate(bill_dict))
                except (ValueError, TypeError):
                    continue
        playbills.sort(key=lambda b: b.played_at, reverse=True)
        return TheaterCollectionDTO(
            completed_show_ids=completed_ids,
            unlocked_badges=badges,
            collected_props=all_props[:40],
            total_plays=total_plays,
            role_swap_count=swap_count,
            recent_playbills=playbills[:12],
        )

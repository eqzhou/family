"""Tenant-scoped persistence for Parent-managed Family Wishes and star redemptions."""

from __future__ import annotations

import sqlite3
import uuid
from collections.abc import Callable
from contextlib import AbstractContextManager

from qinzi_hub.domain.stars import (
    ALLOWED_WISH_ICONS,
    DEFAULT_WISH_TEMPLATES,
    ChildStarSummary,
    StarWish,
)
from qinzi_hub.time_utils import app_now, app_today


class InsufficientStarsError(ValueError):
    """Raised when redeeming a family wish exceeds a child's available stars."""


def row_to_wish(row: sqlite3.Row) -> StarWish:
    """Convert a SQLite star_wishes row into a StarWish domain model."""
    return StarWish(
        id=str(row["id"]),
        child_id=str(row["child_id"]),
        title_zh=str(row["title_zh"]),
        icon_key=str(row["icon_key"]),
        cost_stars=int(row["cost_stars"]),
        redeemed_count=int(row["redeemed_count"]),
        is_active=bool(row["is_active"]),
        created_at=str(row["created_at"]),
        updated_at=str(row["updated_at"]),
    )


def has_any_wishes(conn: sqlite3.Connection, user_id: str, child_id: str) -> bool:
    """Return whether a child has ever had a wish row (active or soft-deleted)."""
    return (
        conn.execute(
            "SELECT 1 FROM star_wishes WHERE user_id = ? AND child_id = ? LIMIT 1",
            (user_id, child_id),
        ).fetchone()
        is not None
    )


def ensure_default_wishes(conn: sqlite3.Connection, user_id: str, child_id: str) -> None:
    """Seed three gentle default family wishes once per child if none have ever existed."""
    if has_any_wishes(conn, user_id, child_id):
        return
    now_iso = app_now().isoformat(timespec="seconds")
    for title_zh, icon_key, cost_stars in DEFAULT_WISH_TEMPLATES:
        conn.execute(
            """INSERT INTO star_wishes
               (id, user_id, child_id, title_zh, icon_key, cost_stars,
                redeemed_count, is_active, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, 0, 1, ?, ?)""",
            (
                f"wish_{uuid.uuid4().hex[:12]}",
                user_id,
                child_id,
                title_zh,
                icon_key,
                cost_stars,
                now_iso,
                now_iso,
            ),
        )


class StarWishesStore:
    """Focused store for family wish CRUD and atomic star redemption."""

    def __init__(
        self,
        connect: Callable[[], AbstractContextManager[sqlite3.Connection]],
        require_child: Callable[[sqlite3.Connection, str, str], None],
        build_summary: Callable[[sqlite3.Connection, str, str], ChildStarSummary],
    ) -> None:
        self._connect = connect
        self._require_child = require_child
        self._build_summary = build_summary

    def list_wishes(self, user_id: str, child_id: str) -> list[StarWish]:
        with self._connect() as conn:
            self._require_child(conn, user_id, child_id)
            if not has_any_wishes(conn, user_id, child_id):
                conn.execute("BEGIN IMMEDIATE")
                self._require_child(conn, user_id, child_id)
                ensure_default_wishes(conn, user_id, child_id)
            rows = conn.execute(
                """SELECT * FROM star_wishes
                   WHERE user_id = ? AND child_id = ? AND is_active = 1
                   ORDER BY cost_stars ASC, created_at ASC""",
                (user_id, child_id),
            ).fetchall()
            return [row_to_wish(r) for r in rows]

    def create_wish(
        self,
        user_id: str,
        child_id: str,
        *,
        title_zh: str,
        cost_stars: int,
        icon_key: str = "star",
    ) -> StarWish:
        clean_title = title_zh.strip()[:60]
        if not clean_title:
            raise ValueError("心愿标题不能为空")
        clean_icon = icon_key if icon_key in ALLOWED_WISH_ICONS else "star"
        safe_cost = max(1, min(int(cost_stars), 500))
        now_iso = app_now().isoformat(timespec="seconds")
        wish_id = f"wish_{uuid.uuid4().hex[:12]}"
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            self._require_child(conn, user_id, child_id)
            ensure_default_wishes(conn, user_id, child_id)
            active_count = int(
                conn.execute(
                    "SELECT COUNT(*) FROM star_wishes WHERE user_id = ? AND child_id = ? AND is_active = 1",
                    (user_id, child_id),
                ).fetchone()[0]
            )
            if active_count >= 12:
                raise ValueError("每个宝贝最多同时设置 12 个家庭心愿")
            row = conn.execute(
                """INSERT INTO star_wishes
                   (id, user_id, child_id, title_zh, icon_key, cost_stars,
                    redeemed_count, is_active, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, 0, 1, ?, ?)
                   RETURNING *""",
                (wish_id, user_id, child_id, clean_title, clean_icon, safe_cost, now_iso, now_iso),
            ).fetchone()
            return row_to_wish(row)

    def update_wish(
        self,
        user_id: str,
        child_id: str,
        wish_id: str,
        *,
        title_zh: str | None = None,
        cost_stars: int | None = None,
        icon_key: str | None = None,
    ) -> StarWish:
        now_iso = app_now().isoformat(timespec="seconds")
        clean_title = title_zh.strip()[:60] if title_zh is not None else None
        if title_zh is not None and not clean_title:
            raise ValueError("心愿标题不能为空")
        clean_icon = icon_key if (icon_key is not None and icon_key in ALLOWED_WISH_ICONS) else None
        safe_cost = max(1, min(int(cost_stars), 500)) if cost_stars is not None else None
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            self._require_child(conn, user_id, child_id)
            row = conn.execute(
                """UPDATE star_wishes
                   SET title_zh = COALESCE(?, title_zh),
                       cost_stars = COALESCE(?, cost_stars),
                       icon_key = COALESCE(?, icon_key),
                       updated_at = ?
                   WHERE user_id = ? AND child_id = ? AND id = ? AND is_active = 1
                   RETURNING *""",
                (clean_title, safe_cost, clean_icon, now_iso, user_id, child_id, wish_id),
            ).fetchone()
            if row is None:
                raise KeyError("未找到该家庭心愿")
            return row_to_wish(row)

    def delete_wish(self, user_id: str, child_id: str, wish_id: str) -> bool:
        now_iso = app_now().isoformat(timespec="seconds")
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            self._require_child(conn, user_id, child_id)
            row = conn.execute(
                """UPDATE star_wishes
                   SET is_active = 0, updated_at = ?
                   WHERE user_id = ? AND child_id = ? AND id = ? AND is_active = 1
                   RETURNING id""",
                (now_iso, user_id, child_id, wish_id),
            ).fetchone()
            if row is None:
                raise KeyError("未找到该家庭心愿")
            return True

    def redeem_wish(
        self, user_id: str, child_id: str, wish_id: str
    ) -> tuple[StarWish, ChildStarSummary]:
        today_str = app_today().isoformat()
        now_iso = app_now().isoformat(timespec="seconds")
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            self._require_child(conn, user_id, child_id)
            wish_row = conn.execute(
                """SELECT * FROM star_wishes
                   WHERE user_id = ? AND child_id = ? AND id = ? AND is_active = 1""",
                (user_id, child_id, wish_id),
            ).fetchone()
            if wish_row is None:
                raise KeyError("未找到该家庭心愿")
            cost = int(wish_row["cost_stars"])
            title_zh = str(wish_row["title_zh"])
            summary = self._build_summary(conn, user_id, child_id)
            if summary.available_stars < cost:
                raise InsufficientStarsError(
                    f"可用星星不足（当前 {summary.available_stars} 颗，需要 {cost} 颗）"
                )
            conn.execute(
                """INSERT INTO star_events
                   (id, user_id, child_id, delta, source, source_key, reason_zh, event_date, created_at)
                   VALUES (?, ?, ?, ?, 'wish_redeem', NULL, ?, ?, ?)""",
                (
                    f"star_{uuid.uuid4().hex[:12]}",
                    user_id,
                    child_id,
                    -cost,
                    f"兑现家庭心愿：{title_zh}",
                    today_str,
                    now_iso,
                ),
            )
            updated_row = conn.execute(
                """UPDATE star_wishes
                   SET redeemed_count = redeemed_count + 1, updated_at = ?
                   WHERE user_id = ? AND child_id = ? AND id = ?
                   RETURNING *""",
                (now_iso, user_id, child_id, wish_id),
            ).fetchone()
            return row_to_wish(updated_row), self._build_summary(conn, user_id, child_id)

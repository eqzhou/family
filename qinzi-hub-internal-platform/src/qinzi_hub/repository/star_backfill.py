"""One-time idempotent starter star backfill helpers for legacy children."""

from __future__ import annotations

import sqlite3
import uuid
from collections.abc import Callable
from contextlib import AbstractContextManager

from qinzi_hub.domain.stars import compute_starter_backfill_stars
from qinzi_hub.repository.star_wishes_store import ensure_default_wishes
from qinzi_hub.time_utils import app_now, app_today

ConnectionFactory = Callable[[], AbstractContextManager[sqlite3.Connection]]
ChildGuard = Callable[[sqlite3.Connection, str, str], None]


def backfill_child_starter_stars(
    connect: ConnectionFactory,
    require_child: ChildGuard,
    user_id: str,
    child_id: str,
) -> int:
    """Grant one-time idempotent starter stars from historical achievements."""
    with connect() as conn:
        conn.execute("BEGIN IMMEDIATE")
        require_child(conn, user_id, child_id)
        has_any = conn.execute(
            "SELECT 1 FROM star_events WHERE user_id = ? AND child_id = ? LIMIT 1",
            (user_id, child_id),
        ).fetchone()
        if has_any is not None:
            return 0
        skills = int(
            conn.execute(
                "SELECT COUNT(*) FROM mastery WHERE user_id = ? AND child_id = ? AND level >= 1",
                (user_id, child_id),
            ).fetchone()[0]
        )
        books = int(
            conn.execute(
                "SELECT COUNT(*) FROM storybooks WHERE user_id = ? AND child_id = ?",
                (user_id, child_id),
            ).fetchone()[0]
        )
        stickers = int(
            conn.execute(
                "SELECT COUNT(*) FROM stickers WHERE user_id = ? AND child_id = ?",
                (user_id, child_id),
            ).fetchone()[0]
        )
        starter, reason = compute_starter_backfill_stars(
            mastered_skills=skills, storybook_count=books, sticker_count=stickers
        )
        if starter <= 0:
            return 0
        now_iso = app_now().isoformat(timespec="seconds")
        conn.execute(
            """INSERT OR IGNORE INTO star_events
               (id, user_id, child_id, delta, source, source_key, reason_zh, event_date, created_at)
               VALUES (?, ?, ?, ?, 'starter_backfill', 'backfill:v1:starter', ?, ?, ?)""",
            (
                f"star_{uuid.uuid4().hex[:12]}",
                user_id,
                child_id,
                starter,
                reason,
                app_today().isoformat(),
                now_iso,
            ),
        )
        ensure_default_wishes(conn, user_id, child_id)
        return starter


def backfill_all_legacy_children(
    connect: ConnectionFactory,
    require_child: ChildGuard,
) -> int:
    """Idempotently grant starter stars to all pre-existing children on startup."""
    with connect() as conn:
        pairs = [
            (str(r["user_id"]), str(r["id"]))
            for r in conn.execute("SELECT user_id, id FROM children").fetchall()
        ]
    total_granted = 0
    for user_id, child_id in pairs:
        try:
            total_granted += backfill_child_starter_stars(connect, require_child, user_id, child_id)
        except KeyError:
            continue
    return total_granted

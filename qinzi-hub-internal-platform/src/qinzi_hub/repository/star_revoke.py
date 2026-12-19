"""Atomic ledger reversal helper for undoable idempotent star awards."""

from __future__ import annotations

import sqlite3

from qinzi_hub.repository.star_wishes_store import InsufficientStarsError


def revoke_stars_by_source_key_in_conn(
    conn: sqlite3.Connection,
    user_id: str,
    child_id: str,
    *,
    source: str,
    source_key: str,
) -> int:
    """Atomically delete one positive star event identified by source & source_key.

    Returns the reverted star count (0 if already revoked or never awarded).
    Raises ``InsufficientStarsError`` if reverting would leave the child's ledger negative.
    """
    cleaned_key = source_key.strip()[:120]
    if not cleaned_key:
        return 0
    row = conn.execute(
        """SELECT id, delta FROM star_events
           WHERE user_id = ? AND child_id = ? AND source = ? AND source_key = ?""",
        (user_id, child_id, source, cleaned_key),
    ).fetchone()
    if row is None:
        return 0
    event_id = str(row["id"])
    delta = int(row["delta"])
    if delta <= 0:
        return 0
    agg = conn.execute(
        """SELECT
               COALESCE(SUM(CASE WHEN delta > 0 THEN delta ELSE 0 END), 0) AS total_earned,
               COALESCE(SUM(CASE WHEN delta < 0 THEN -delta ELSE 0 END), 0) AS total_spent
           FROM star_events
           WHERE user_id = ? AND child_id = ?""",
        (user_id, child_id),
    ).fetchone()
    raw_available = (int(agg["total_earned"]) - int(agg["total_spent"])) if agg else 0
    if raw_available < delta:
        raise InsufficientStarsError(
            f"本次奖励的 {delta} 颗星星已用于兑现心愿，暂无法撤销打卡"
        )
    deleted = conn.execute(
        "DELETE FROM star_events WHERE user_id = ? AND child_id = ? AND id = ?",
        (user_id, child_id, event_id),
    )
    return delta if deleted.rowcount > 0 else 0

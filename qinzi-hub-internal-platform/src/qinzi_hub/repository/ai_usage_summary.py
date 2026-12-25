"""Lightweight global daily AI spend aggregation for gateway budget hydration."""

from __future__ import annotations

from datetime import date
from pathlib import Path

from qinzi_hub.repository.sqlite_conn import ensure_schema_initialized, open_sqlite_connection
from qinzi_hub.time_utils import app_today


def get_global_daily_spend(
    db_path: Path, *, on_date: date | None = None
) -> tuple[float, int]:
    """Sum daily estimated USD spend and image call count across all users from ai_usage_daily."""
    ensure_schema_initialized(db_path)
    target = (on_date or app_today()).isoformat()
    with open_sqlite_connection(db_path) as conn:
        row = conn.execute(
            """SELECT COALESCE(SUM(estimated_cost_usd), 0.0), COALESCE(SUM(image_calls), 0)
               FROM ai_usage_daily WHERE usage_date = ?""",
            (target,),
        ).fetchone()
    if row is None:
        return 0.0, 0
    return round(max(0.0, float(row[0] or 0.0)), 6), max(0, int(row[1] or 0))

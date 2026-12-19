"""Idempotent additive SQLite schema for Weekend Outing (周末亲子)."""

from __future__ import annotations

import hashlib
import json
import sqlite3

from qinzi_hub.time_utils import app_now

from weekend_outing.domain import BUILTIN_PACKING_TEMPLATES

OUTING_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS outing_places (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name_zh TEXT NOT NULL,
    setting_type TEXT NOT NULL DEFAULT 'outdoor'
        CHECK (setting_type IN ('indoor', 'outdoor', 'mixed')),
    rain_friendly INTEGER NOT NULL DEFAULT 0,
    drive_minutes INTEGER NOT NULL DEFAULT 25 CHECK (drive_minutes BETWEEN 0 AND 480),
    stroller_friendly INTEGER NOT NULL DEFAULT 1,
    nursing_room INTEGER NOT NULL DEFAULT 0,
    min_age REAL NOT NULL DEFAULT 1.0,
    max_age REAL NOT NULL DEFAULT 10.0,
    reservation_tip_zh TEXT NOT NULL DEFAULT '',
    visited_count INTEGER NOT NULL DEFAULT 0 CHECK (visited_count >= 0),
    pitfall_notes_zh TEXT NOT NULL DEFAULT '',
    tags_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_outing_places_user
    ON outing_places(user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS outing_packing_templates (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'custom'
        CHECK (category IN ('water_play', 'park', 'museum', 'camping', 'custom')),
    title_zh TEXT NOT NULL,
    items_json TEXT NOT NULL DEFAULT '[]',
    is_builtin INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_outing_packing_templates_user
    ON outing_packing_templates(user_id, category);

CREATE TABLE IF NOT EXISTS outing_plans (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title_zh TEXT NOT NULL,
    planned_date TEXT NOT NULL,
    place_id TEXT,
    place_name_zh TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'park'
        CHECK (category IN ('water_play', 'park', 'museum', 'camping', 'custom')),
    participant_child_ids_json TEXT NOT NULL DEFAULT '[]',
    sunny_plan_json TEXT NOT NULL DEFAULT '{}',
    rainy_plan_json TEXT NOT NULL DEFAULT '{}',
    bingo_items_json TEXT NOT NULL DEFAULT '[]',
    packing_items_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'planned'
        CHECK (status IN ('planned', 'completed')),
    generated_by TEXT NOT NULL DEFAULT 'manual'
        CHECK (generated_by IN ('manual', 'ai', 'offline_fallback')),
    review_rating INTEGER CHECK (review_rating IS NULL OR review_rating BETWEEN 1 AND 5),
    review_notes_zh TEXT NOT NULL DEFAULT '',
    review_quote_zh TEXT NOT NULL DEFAULT '',
    review_photos_json TEXT NOT NULL DEFAULT '[]',
    bedtime_memory_seed_zh TEXT NOT NULL DEFAULT '',
    completed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_outing_plans_user_date
    ON outing_plans(user_id, planned_date DESC, created_at DESC);
"""

_COLUMN_EXTENSIONS: tuple[tuple[str, tuple[tuple[str, str], ...]], ...] = (
    ("outing_places", (("tags_json", "TEXT NOT NULL DEFAULT '[]'"),)),
    ("outing_plans", (("bedtime_memory_seed_zh", "TEXT NOT NULL DEFAULT ''"),)),
)


def apply_outing_schema(conn: sqlite3.Connection) -> None:
    """Create outing tables and apply additive column checks idempotently."""
    conn.executescript(OUTING_SCHEMA_SQL)
    for table, cols in _COLUMN_EXTENSIONS:
        existing = {row[1] for row in conn.execute(f"PRAGMA table_info({table})").fetchall()}
        if not existing:
            continue
        for name, definition in cols:
            if name not in existing:
                conn.execute(f"ALTER TABLE {table} ADD COLUMN {name} {definition}")


def ensure_default_packing_templates(conn: sqlite3.Connection, user_id: str) -> None:
    """Seed the 4 reusable household packing templates once per account."""
    has_any = conn.execute(
        "SELECT 1 FROM outing_packing_templates WHERE user_id = ? LIMIT 1",
        (user_id,),
    ).fetchone()
    if has_any is not None:
        return
    now_iso = app_now().isoformat(timespec="seconds")
    user_hash = hashlib.sha256(user_id.encode("utf-8")).hexdigest()[:8]
    for category, title_zh, raw_items in BUILTIN_PACKING_TEMPLATES:
        tpl_id = f"ptpl_{user_hash}_{category}"
        items = [
            {"id": f"pi_{category}_{idx + 1}", "label_zh": label, "essential": essential}
            for idx, (label, essential) in enumerate(raw_items)
        ]
        conn.execute(
            """
            INSERT OR IGNORE INTO outing_packing_templates
            (id, user_id, category, title_zh, items_json, is_builtin, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, 1, ?, ?)
            """,
            (tpl_id, user_id, category, title_zh, json.dumps(items, ensure_ascii=False), now_iso, now_iso),
        )

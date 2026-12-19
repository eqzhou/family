"""Additive SQLite schema extensions kept separate from core schema.py."""

from __future__ import annotations

import sqlite3

EXTENSIONS_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS theater_collections (
    user_id TEXT NOT NULL,
    child_id TEXT NOT NULL,
    show_id TEXT NOT NULL,
    badge_zh TEXT NOT NULL DEFAULT '',
    props_json TEXT NOT NULL DEFAULT '[]',
    playbills_json TEXT NOT NULL DEFAULT '[]',
    play_count INTEGER NOT NULL DEFAULT 1,
    role_swap_completed INTEGER NOT NULL DEFAULT 0,
    last_played_at TEXT NOT NULL,
    PRIMARY KEY (user_id, child_id, show_id)
);
CREATE INDEX IF NOT EXISTS idx_theater_collections_child
    ON theater_collections(user_id, child_id, last_played_at DESC);

CREATE TABLE IF NOT EXISTS family_media (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    child_id TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('photo', 'audio', 'sketch')),
    mime_type TEXT NOT NULL,
    byte_size INTEGER NOT NULL CHECK (byte_size >= 0),
    rel_path TEXT NOT NULL,
    caption_zh TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_family_media_child
    ON family_media(user_id, child_id, created_at DESC);

CREATE TABLE IF NOT EXISTS bedtime_preferences (
    user_id TEXT NOT NULL,
    child_id TEXT NOT NULL,
    parent_voice_media_id TEXT NOT NULL DEFAULT '',
    play_parent_voice_mode TEXT NOT NULL DEFAULT 'both'
        CHECK (play_parent_voice_mode IN ('before', 'after', 'both', 'off')),
    series_memory_json TEXT NOT NULL DEFAULT '{}',
    updated_at TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (user_id, child_id)
);

CREATE TABLE IF NOT EXISTS child_badge_unlocks (
    user_id TEXT NOT NULL,
    child_id TEXT NOT NULL,
    badge_id TEXT NOT NULL,
    unlocked_at TEXT NOT NULL,
    PRIMARY KEY (user_id, child_id, badge_id)
);
CREATE INDEX IF NOT EXISTS idx_child_badge_unlocks_child
    ON child_badge_unlocks(user_id, child_id, unlocked_at DESC);

CREATE TABLE IF NOT EXISTS child_sticker_boards (
    user_id TEXT NOT NULL,
    child_id TEXT NOT NULL,
    active_scene TEXT NOT NULL DEFAULT 'forest'
        CHECK (active_scene IN ('forest', 'ocean', 'sky')),
    active_jar_skin TEXT NOT NULL DEFAULT 'honey'
        CHECK (active_jar_skin IN ('honey', 'galaxy', 'rainbow', 'moon')),
    placements_json TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (user_id, child_id)
);

CREATE TABLE IF NOT EXISTS coplay_rounds (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    teacher_id TEXT NOT NULL,
    learner_id TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('vocab', 'number')),
    correct_choice_id TEXT NOT NULL,
    round_date TEXT NOT NULL,
    completed INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_coplay_rounds_user_date
    ON coplay_rounds(user_id, round_date DESC);

CREATE TABLE IF NOT EXISTS family_shared_wishes (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title_zh TEXT NOT NULL,
    icon_key TEXT NOT NULL DEFAULT 'frog',
    target_stars INTEGER NOT NULL CHECK (target_stars >= 1),
    redeemed_count INTEGER NOT NULL DEFAULT 0 CHECK (redeemed_count >= 0),
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_family_shared_wishes_user
    ON family_shared_wishes(user_id, is_active, target_stars);
"""


_COLUMN_EXTENSIONS: tuple[tuple[str, tuple[tuple[str, str], ...]], ...] = (
    ("stickers", (("audio_url", "TEXT"),)),
    (
        "children",
        (
            ("birth_date", "TEXT DEFAULT ''"),
            ("gender", "TEXT DEFAULT ''"),
            ("hidden_studios_json", "TEXT DEFAULT '[]'"),
            ("bedtime_hour", "INTEGER DEFAULT 21"),
        ),
    ),
    (
        "growth_milestones",
        (
            ("media_urls_json", "TEXT DEFAULT '[]'"),
            ("audio_url", "TEXT DEFAULT ''"),
            ("location_zh", "TEXT DEFAULT ''"),
        ),
    ),
    (
        "family_habits",
        (
            ("category", "TEXT DEFAULT 'companion'"),
            ("time_of_day", "TEXT DEFAULT 'any'"),
            ("schedule_rule", "TEXT DEFAULT 'daily'"),
        ),
    ),
    (
        "family_habit_checkins",
        (
            ("companion_role", "TEXT DEFAULT 'family'"),
            ("photo_url", "TEXT DEFAULT ''"),
            ("mood_tag", "TEXT DEFAULT ''"),
        ),
    ),
)


def apply_schema_extensions(conn: sqlite3.Connection) -> None:
    """Apply additive, idempotent schema extensions after core tables exist."""
    conn.executescript(EXTENSIONS_SCHEMA_SQL)
    for table, columns_to_add in _COLUMN_EXTENSIONS:
        existing = {row[1] for row in conn.execute(f"PRAGMA table_info({table})").fetchall()}
        if not existing:
            continue
        for col_name, col_def in columns_to_add:
            if col_name not in existing:
                conn.execute(f"ALTER TABLE {table} ADD COLUMN {col_name} {col_def}")

"""Idempotent SQLite schema and non-destructive legacy tenant migration."""

from __future__ import annotations

import sqlite3

from qinzi_hub.repository.migrations import (
    BASELINE_MIGRATION_NAME as BASELINE_MIGRATION_NAME,
)
from qinzi_hub.repository.migrations import (
    SCHEMA_VERSION as SCHEMA_VERSION,
)
from qinzi_hub.repository.migrations import (
    apply_schema_migrations,
)
from qinzi_hub.repository.schema_extensions import apply_schema_extensions

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS children (
    user_id TEXT NOT NULL DEFAULT 'legacy_owner',
    created_at TEXT NOT NULL DEFAULT '',
    id TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    age_years REAL NOT NULL,
    mode TEXT NOT NULL,
    avatar_emoji TEXT NOT NULL,
    interests_json TEXT NOT NULL,
    math_stage TEXT NOT NULL,
    english_stage TEXT NOT NULL,
    daily_limit_seconds INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS mastery (
    user_id TEXT NOT NULL DEFAULT 'legacy_owner',
    child_id TEXT NOT NULL,
    domain TEXT NOT NULL,
    skill_id TEXT NOT NULL,
    level INTEGER NOT NULL DEFAULT 0,
    streak INTEGER NOT NULL DEFAULT 0,
    wrong_streak INTEGER NOT NULL DEFAULT 0,
    total_attempts INTEGER NOT NULL DEFAULT 0,
    correct_attempts INTEGER NOT NULL DEFAULT 0,
    needs_review INTEGER NOT NULL DEFAULT 0,
    last_practiced TEXT,
    listen_count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (child_id, domain, skill_id)
);
CREATE TABLE IF NOT EXISTS daily_sessions (
    user_id TEXT NOT NULL DEFAULT 'legacy_owner',
    child_id TEXT NOT NULL,
    session_date TEXT NOT NULL,
    elapsed_seconds INTEGER NOT NULL DEFAULT 0,
    bonus_seconds INTEGER NOT NULL DEFAULT 0,
    completed_missions INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (child_id, session_date)
);
CREATE TABLE IF NOT EXISTS stickers (
    user_id TEXT NOT NULL DEFAULT 'legacy_owner',
    id TEXT PRIMARY KEY,
    child_id TEXT NOT NULL,
    english_phrase TEXT NOT NULL,
    icon_key TEXT NOT NULL,
    color_hex TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    image_url TEXT,
    sketch_url TEXT,
    model_used TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS parent_reports (
    user_id TEXT NOT NULL DEFAULT 'legacy_owner',
    child_id TEXT NOT NULL,
    report_date TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    PRIMARY KEY (child_id, report_date)
);
CREATE TABLE IF NOT EXISTS storybooks (
    user_id TEXT NOT NULL DEFAULT 'legacy_owner',
    id TEXT PRIMARY KEY,
    child_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    payload_json TEXT NOT NULL
);
"""


AUTH_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,                         -- usr_<12位十六进制>
    username TEXT NOT NULL UNIQUE,               -- 小写归一化用户名，3..32位
    display_name TEXT NOT NULL,                  -- 显示名称，1..40位
    password_hash TEXT NOT NULL,                 -- scrypt$<n>$<r>$<p>$<b64_salt>$<b64_dk>
    role TEXT NOT NULL DEFAULT 'member'          -- 'admin' | 'member'
        CHECK (role IN ('admin', 'member')),
    is_active INTEGER NOT NULL DEFAULT 1,        -- 1=启用, 0=禁用
    created_at TEXT NOT NULL,                    -- UTC ISO-8601 (YYYY-MM-DDTHH:MM:SSZ)
    updated_at TEXT NOT NULL,
    last_login_at TEXT
);

CREATE TABLE IF NOT EXISTS auth_sessions (
    id TEXT PRIMARY KEY,                         -- ses_<12位十六进制>
    user_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,             -- 64位 hex SHA-256（不存明文 token）
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,                    -- 默认 created_at + 90d（滑动续期更新）
    last_seen_at TEXT NOT NULL,
    user_agent TEXT NOT NULL DEFAULT '',
    ip_address TEXT NOT NULL DEFAULT '',
    revoked_at TEXT,                             -- 非空表示已登出/吊销
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_user_id ON auth_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires_at ON auth_sessions(expires_at);

CREATE TABLE IF NOT EXISTS invite_codes (
    id TEXT PRIMARY KEY,                         -- inv_<12位十六进制>
    code TEXT NOT NULL UNIQUE,                   -- 邀请码文本（大小写不敏感比对或统一去空格大写存储）
    note TEXT NOT NULL DEFAULT '',               -- 备注（如“发给表姐一家”）
    created_by TEXT NOT NULL,                    -- 管理员 user_id
    max_uses INTEGER NOT NULL DEFAULT 1 CHECK (max_uses >= 1),
    used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
    expires_at TEXT,                             -- 可选 UTC ISO-8601 过期时间
    revoked_at TEXT,                             -- 非空表示已作废
    created_at TEXT NOT NULL,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_invite_codes_created_by ON invite_codes(created_by);

CREATE TABLE IF NOT EXISTS user_settings (
    user_id TEXT NOT NULL,                       -- 隔离主键（存量迁移初始为 'legacy_owner'）
    key TEXT NOT NULL,                           -- 如 'parent_pin'
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (user_id, key)
);

CREATE TABLE IF NOT EXISTS ai_usage_daily (
    user_id TEXT NOT NULL,
    usage_date TEXT NOT NULL,                    -- YYYY-MM-DD（服务器本地自然日，与 daily_sessions 对齐）
    ai_calls INTEGER NOT NULL DEFAULT 0,
    image_calls INTEGER NOT NULL DEFAULT 0,
    tts_calls INTEGER NOT NULL DEFAULT 0,
    stt_calls INTEGER NOT NULL DEFAULT 0,
    estimated_cost_usd REAL NOT NULL DEFAULT 0.0,
    updated_at TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (user_id, usage_date)
);
CREATE INDEX IF NOT EXISTS idx_ai_usage_daily_date ON ai_usage_daily(usage_date);
"""

TENANT_TABLES = {
    "children": "user_id",
    "mastery": "user_id, child_id, domain",
    "daily_sessions": "user_id, child_id, session_date",
    "stickers": "user_id, child_id, created_at DESC",
    "parent_reports": "user_id, child_id, report_date DESC",
    "storybooks": "user_id, child_id, created_at DESC",
}

PROGRESS_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS star_events (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    child_id TEXT NOT NULL,
    delta INTEGER NOT NULL CHECK (delta != 0),
    source TEXT NOT NULL,
    source_key TEXT,
    reason_zh TEXT NOT NULL,
    event_date TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_star_events_idempotent
    ON star_events(user_id, child_id, source_key)
    WHERE source_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_star_events_child_date
    ON star_events(user_id, child_id, event_date, created_at DESC);

CREATE TABLE IF NOT EXISTS star_wishes (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    child_id TEXT NOT NULL,
    title_zh TEXT NOT NULL,
    icon_key TEXT NOT NULL DEFAULT 'star',
    cost_stars INTEGER NOT NULL CHECK (cost_stars >= 1),
    redeemed_count INTEGER NOT NULL DEFAULT 0 CHECK (redeemed_count >= 0),
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_star_wishes_child
    ON star_wishes(user_id, child_id, is_active, cost_stars);

CREATE TABLE IF NOT EXISTS learning_resume_state (
    user_id TEXT NOT NULL,
    child_id TEXT NOT NULL,
    studio TEXT NOT NULL,
    title_zh TEXT NOT NULL,
    subtitle_zh TEXT NOT NULL,
    cursor_json TEXT NOT NULL DEFAULT '{}',
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, child_id, studio)
);
CREATE INDEX IF NOT EXISTS idx_resume_state_latest
    ON learning_resume_state(user_id, child_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS active_missions (
    session_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    child_id TEXT NOT NULL,
    track TEXT NOT NULL,
    session_date TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    current_step_idx INTEGER NOT NULL DEFAULT 0,
    completed INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_active_missions_lookup
    ON active_missions(user_id, child_id, track, completed, updated_at DESC);
"""

COMPANION_SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS growth_milestones (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    child_id TEXT NOT NULL,
    category TEXT NOT NULL
        CHECK (category IN ('first_time', 'quote', 'body_growth', 'outing', 'proud_moment')),
    title_zh TEXT NOT NULL,
    note_zh TEXT NOT NULL DEFAULT '',
    happened_date TEXT NOT NULL,
    icon_key TEXT NOT NULL DEFAULT 'star',
    height_cm REAL,
    weight_kg REAL,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_growth_milestones_child_date
    ON growth_milestones(user_id, child_id, happened_date DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS family_habits (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    child_id TEXT NOT NULL,
    title_zh TEXT NOT NULL,
    subtitle_zh TEXT NOT NULL DEFAULT '',
    icon_key TEXT NOT NULL DEFAULT 'star',
    reward_stars INTEGER NOT NULL DEFAULT 1 CHECK (reward_stars BETWEEN 1 AND 3),
    is_active INTEGER NOT NULL DEFAULT 1,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_family_habits_child
    ON family_habits(user_id, child_id, is_active, sort_order, created_at);

CREATE TABLE IF NOT EXISTS family_habit_checkins (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    child_id TEXT NOT NULL,
    habit_id TEXT NOT NULL,
    checkin_date TEXT NOT NULL,
    note_zh TEXT NOT NULL DEFAULT '',
    stars_awarded INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    UNIQUE (user_id, child_id, habit_id, checkin_date)
);
CREATE INDEX IF NOT EXISTS idx_family_habit_checkins_date
    ON family_habit_checkins(user_id, child_id, checkin_date DESC);
"""

CHILD_OWNED_TABLES = (
    *TENANT_TABLES,
    "star_events",
    "star_wishes",
    "learning_resume_state",
    "active_missions",
    "growth_milestones",
    "family_habits",
    "family_habit_checkins",
    "theater_collections",
    "family_media",
    "bedtime_preferences",
    "child_badge_unlocks",
    "child_sticker_boards",
)


SCHEMA_MIGRATIONS_SQL = """
CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL
);
"""


def get_schema_version(conn: sqlite3.Connection) -> int:
    """Return highest recorded migration version (falling back to PRAGMA user_version)."""
    has_table = conn.execute(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='schema_migrations'"
    ).fetchone()
    if has_table:
        row = conn.execute("SELECT COALESCE(MAX(version), 0) FROM schema_migrations").fetchone()
        if row is not None and int(row[0]) > 0:
            return int(row[0])
    uv_row = conn.execute("PRAGMA user_version").fetchone()
    return int(uv_row[0]) if uv_row is not None else 0


def initialize_database(conn: sqlite3.Connection, default_pin: str = "1234") -> None:
    """Create tables, preserve legacy tenant data, and record schema migration version."""
    conn.executescript(SCHEMA_SQL)
    conn.executescript(AUTH_SCHEMA_SQL)
    conn.executescript(PROGRESS_SCHEMA_SQL)
    conn.executescript(COMPANION_SCHEMA_SQL)
    conn.executescript(SCHEMA_MIGRATIONS_SQL)
    apply_schema_extensions(conn)
    conn.execute("BEGIN IMMEDIATE")
    for table, index_columns in TENANT_TABLES.items():
        columns = {row[1] for row in conn.execute(f"PRAGMA table_info({table})")}
        if "user_id" not in columns:
            conn.execute(
                f"ALTER TABLE {table} ADD COLUMN user_id TEXT NOT NULL DEFAULT 'legacy_owner'"
            )
        name = f"idx_{table}_user_id" if table == "children" else f"idx_{table}_user_child"
        conn.execute(f"CREATE INDEX IF NOT EXISTS {name} ON {table}({index_columns})")
    child_cols = {row[1] for row in conn.execute("PRAGMA table_info(children)")}
    if "created_at" not in child_cols:
        conn.execute("ALTER TABLE children ADD COLUMN created_at TEXT NOT NULL DEFAULT ''")
    mastery_cols = {row[1] for row in conn.execute("PRAGMA table_info(mastery)")}
    if "listen_count" not in mastery_cols:
        conn.execute("ALTER TABLE mastery ADD COLUMN listen_count INTEGER NOT NULL DEFAULT 0")
    cols = {row[1] for row in conn.execute("PRAGMA table_info(stickers)").fetchall()}
    if "sketch_url" not in cols:
        conn.execute("ALTER TABLE stickers ADD COLUMN sketch_url TEXT")
    if "model_used" not in cols:
        conn.execute("ALTER TABLE stickers ADD COLUMN model_used TEXT NOT NULL DEFAULT ''")
    conn.execute(
        "INSERT OR IGNORE INTO settings (key, value) VALUES ('parent_pin', ?)",
        (default_pin,),
    )
    conn.execute("""INSERT OR IGNORE INTO user_settings (user_id, key, value)
        SELECT 'legacy_owner', key, value FROM settings WHERE key = 'parent_pin'
        AND NOT EXISTS (SELECT 1 FROM settings WHERE key = 'legacy_owner_user_id')""")
    apply_schema_migrations(conn)

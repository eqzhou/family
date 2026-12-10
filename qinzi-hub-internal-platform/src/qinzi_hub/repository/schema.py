"""Idempotent SQLite schema and non-destructive legacy tenant migration."""

from __future__ import annotations

import sqlite3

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


def initialize_database(conn: sqlite3.Connection, default_pin: str = "1234") -> None:
    """Create tables and preserve existing data under the legacy tenant."""
    conn.executescript(SCHEMA_SQL)
    conn.executescript(AUTH_SCHEMA_SQL)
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

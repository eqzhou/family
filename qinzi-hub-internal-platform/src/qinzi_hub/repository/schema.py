"""SQLite DDL schema and default zero-foundation sibling profile seeding."""

from __future__ import annotations

import json
import sqlite3

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS children (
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
    child_id TEXT NOT NULL,
    session_date TEXT NOT NULL,
    elapsed_seconds INTEGER NOT NULL DEFAULT 0,
    bonus_seconds INTEGER NOT NULL DEFAULT 0,
    completed_missions INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (child_id, session_date)
);
CREATE TABLE IF NOT EXISTS stickers (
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
    child_id TEXT NOT NULL,
    report_date TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    PRIMARY KEY (child_id, report_date)
);
CREATE TABLE IF NOT EXISTS storybooks (
    id TEXT PRIMARY KEY,
    child_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    payload_json TEXT NOT NULL
);
"""


def initialize_database(conn: sqlite3.Connection, default_pin: str = "1234") -> None:
    """Create tables and seed default sister (6yo) and brother (3.5yo) profiles if empty."""
    conn.executescript(SCHEMA_SQL)
    conn.execute("BEGIN IMMEDIATE")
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
    existing = conn.execute("SELECT COUNT(*) AS cnt FROM children").fetchone()["cnt"]
    if existing == 0:
        seeds = [
            (
                "sister",
                "姐姐",
                6.0,
                "explorer",
                "🦄",
                json.dumps(["小兔子", "彩虹", "恐龙", "草莓"], ensure_ascii=False),
                "M0",
                "E0",
                900,
            ),
            (
                "brother",
                "弟弟",
                3.5,
                "director",
                "🦖",
                json.dumps(["挖掘机", "小青蛙", "小汽车", "积木"], ensure_ascii=False),
                "M0",
                "E0",
                600,
            ),
        ]
        conn.executemany(
            """
            INSERT INTO children
            (id, display_name, age_years, mode, avatar_emoji, interests_json,
             math_stage, english_stage, daily_limit_seconds)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            seeds,
        )

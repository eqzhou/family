"""Ordered, idempotent SQLite schema migrations applied inside initialize_database."""

from __future__ import annotations

import sqlite3

from qinzi_hub.safety.session_auth import format_utc_iso, utc_now

SCHEMA_VERSION = 2
BASELINE_MIGRATION_NAME = "baseline_v1"

# Each entry: (version, name, tuple_of_ddl_statements).
# Individual statements (not executescript) keep every migration inside the caller's transaction.
INCREMENTAL_MIGRATIONS: tuple[tuple[int, str, tuple[str, ...]], ...] = (
    (
        2,
        "rate_limit_attempts_v2",
        (
            """CREATE TABLE IF NOT EXISTS rate_limit_attempts (
                bucket_key TEXT NOT NULL,
                attempted_at REAL NOT NULL
            )""",
            """CREATE INDEX IF NOT EXISTS idx_rate_limit_attempts_bucket_time
                ON rate_limit_attempts(bucket_key, attempted_at)""",
        ),
    ),
)


def apply_schema_migrations(conn: sqlite3.Connection) -> None:
    """Record baseline v1 and apply any unrecorded incremental migrations atomically."""
    now_iso = format_utc_iso(utc_now())
    conn.execute(
        "INSERT OR IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)",
        (1, BASELINE_MIGRATION_NAME, now_iso),
    )
    applied = {
        int(row[0]) for row in conn.execute("SELECT version FROM schema_migrations").fetchall()
    }
    for version, name, statements in INCREMENTAL_MIGRATIONS:
        if version not in applied:
            for stmt in statements:
                conn.execute(stmt)
            conn.execute(
                "INSERT OR IGNORE INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)",
                (version, name, now_iso),
            )
            applied.add(version)
    uv_row = conn.execute("PRAGMA user_version").fetchone()
    if uv_row is None or int(uv_row[0]) < SCHEMA_VERSION:
        conn.execute(f"PRAGMA user_version = {SCHEMA_VERSION}")

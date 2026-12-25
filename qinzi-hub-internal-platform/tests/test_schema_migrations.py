"""Tests for SQLite schema_migrations versioning, single-init dedup, and child cleanup hooks."""

from __future__ import annotations

import json
import sqlite3
from pathlib import Path

from qinzi_hub.repository.schema import (
    BASELINE_MIGRATION_NAME,
    SCHEMA_SQL,
    SCHEMA_VERSION,
    get_schema_version,
    initialize_database,
)
from qinzi_hub.repository.sqlite_conn import (
    ensure_schema_initialized,
    open_sqlite_connection,
    reset_schema_init_cache,
)
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from weekend_outing.domain import CreateOutingPlanReq
from weekend_outing.store import WeekendOutingStore, cleanup_child_from_outing_plans


def test_fresh_database_records_schema_migrations_and_user_version(tmp_path: Path) -> None:
    db_path = tmp_path / "fresh.db"
    ran_first = ensure_schema_initialized(db_path)
    assert ran_first is True

    with open_sqlite_connection(db_path) as conn:
        assert SCHEMA_VERSION == 2
        assert get_schema_version(conn) == 2
        assert conn.execute("PRAGMA user_version").fetchone()[0] == 2
        rows = conn.execute(
            "SELECT version, name, applied_at FROM schema_migrations ORDER BY version"
        ).fetchall()
        assert [(r["version"], r["name"]) for r in rows] == [
            (1, BASELINE_MIGRATION_NAME),
            (2, "rate_limit_attempts_v2"),
        ]
        assert all(r["applied_at"].endswith("Z") for r in rows)
        has_rl = conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='rate_limit_attempts'"
        ).fetchone()
        assert has_rl is not None

    # Repeated call on identical DB file is deduplicated in-process
    assert ensure_schema_initialized(db_path) is False


def test_legacy_database_without_schema_migrations_upgrades_smoothly(tmp_path: Path) -> None:
    db_path = tmp_path / "legacy.db"
    conn = sqlite3.connect(db_path)
    conn.executescript(SCHEMA_SQL)
    conn.execute(
        """INSERT INTO children
           (id, display_name, age_years, mode, avatar_emoji, interests_json,
            math_stage, english_stage, daily_limit_seconds)
           VALUES ('chd_legacy', '乐乐', 6.0, 'explorer', '🦊', '[]', 'M1', 'E1', 1200)"""
    )
    conn.commit()
    conn.close()

    reset_schema_init_cache()
    assert ensure_schema_initialized(db_path) is True

    with open_sqlite_connection(db_path) as conn:
        assert get_schema_version(conn) == SCHEMA_VERSION
        assert conn.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION
        row = conn.execute("SELECT display_name FROM children WHERE id = 'chd_legacy'").fetchone()
        assert row is not None and row["display_name"] == "乐乐"
        # Direct idempotent call keeps exactly v1 + v2 rows
        initialize_database(conn)
        count = conn.execute("SELECT COUNT(*) FROM schema_migrations").fetchone()[0]
        assert count == 2


def test_v1_database_upgrades_smoothly_to_v2(tmp_path: Path) -> None:
    db_path = tmp_path / "v1_only.db"
    ensure_schema_initialized(db_path)
    with sqlite3.connect(db_path) as conn:
        conn.execute("DROP TABLE rate_limit_attempts")
        conn.execute("DELETE FROM schema_migrations WHERE version >= 2")
        conn.execute("PRAGMA user_version = 1")
        conn.commit()

    assert ensure_schema_initialized(db_path) is True
    with open_sqlite_connection(db_path) as conn:
        assert get_schema_version(conn) == 2
        assert conn.execute("PRAGMA user_version").fetchone()[0] == 2
        has_rl = conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='rate_limit_attempts'"
        ).fetchone()
        assert has_rl is not None


def test_delete_and_recreate_same_path_does_not_skip_initialization(tmp_path: Path) -> None:
    db_path = tmp_path / "recreated.db"
    assert ensure_schema_initialized(db_path) is True
    assert ensure_schema_initialized(db_path) is False

    # Delete DB and WAL/SHM sidecars, then recreate at the exact same path
    for suffix in ("", "-wal", "-shm"):
        Path(f"{db_path}{suffix}").unlink(missing_ok=True)

    assert ensure_schema_initialized(db_path) is True
    with open_sqlite_connection(db_path) as conn:
        assert get_schema_version(conn) == SCHEMA_VERSION
        tables = {
            str(r[0])
            for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
        }
        assert {"children", "users", "schema_migrations"}.issubset(tables)


def test_child_cleanup_hook_decouples_outing_plans_and_runs_atomically(tmp_path: Path) -> None:
    # 1. Standalone qinzi_hub repo without hooks deletes child cleanly
    solo_db = tmp_path / "solo.db"
    solo_repo = SQLiteLearnerRepository(solo_db)
    solo_child = solo_repo.create_child("usr_solo", display_name="小星", age_years=4.5, mode="explorer")
    solo_repo.delete_child("usr_solo", solo_child.id)
    assert solo_repo.list_children("usr_solo") == []

    # 2. Repo with injected weekend_outing hook removes deleted child from outing_plans atomically
    db_path = tmp_path / "hooked.db"
    repo = SQLiteLearnerRepository(
        db_path, child_cleanup_hooks=(cleanup_child_from_outing_plans,)
    )
    outing_store = WeekendOutingStore(db_path)
    uid = "usr_family"
    c1 = repo.create_child(uid, display_name="姐姐", age_years=6.0, mode="director")
    c2 = repo.create_child(uid, display_name="妹妹", age_years=3.5, mode="explorer")

    plan = outing_store.create_plan(
        uid,
        CreateOutingPlanReq(
            title_zh="周六公园野餐",
            place_name_zh="莲花山公园",
            participant_child_ids=[c1.id, c2.id],
        ),
    )
    assert plan.participant_child_ids == [c1.id, c2.id]

    repo.delete_child(uid, c1.id)
    updated = outing_store.get_plan(uid, plan.id)
    assert updated.participant_child_ids == [c2.id]

    with open_sqlite_connection(db_path) as conn:
        raw = conn.execute(
            "SELECT participant_child_ids_json FROM outing_plans WHERE id = ?", (plan.id,)
        ).fetchone()[0]
        assert json.loads(raw) == [c2.id]

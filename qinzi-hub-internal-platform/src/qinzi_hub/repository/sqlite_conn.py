"""Safe SQLite connection lifecycle helpers with WAL initialization and single-init dedup."""

from __future__ import annotations

import os
import sqlite3
import threading
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

_CONNECT_TIMEOUT_SECONDS = 15.0
_BUSY_TIMEOUT_MS = 5000
_INIT_LOCK = threading.Lock()
_INITIALIZED_DBS: set[tuple[str, int, int, int, int, int, int]] = set()


def _db_fingerprint(db_path: Path) -> tuple[str, int, int, int, int, int, int] | None:
    try:
        st = os.stat(db_path)
    except OSError:
        return None
    if st.st_size <= 0:
        return None
    birth_ns = int(getattr(st, "st_birthtime_ns", 0))
    try:
        wal_st = os.stat(f"{db_path}-wal")
        wal_size, wal_mtime_ns = wal_st.st_size, wal_st.st_mtime_ns
    except OSError:
        wal_size, wal_mtime_ns = 0, 0
    return (
        str(db_path.resolve()),
        st.st_dev,
        st.st_ino,
        birth_ns,
        st.st_mtime_ns,
        wal_size,
        wal_mtime_ns,
    )


def reset_schema_init_cache() -> None:
    """Clear in-process schema initialization cache (primarily for tests)."""
    with _INIT_LOCK:
        _INITIALIZED_DBS.clear()


def enable_sqlite_wal(db_path: Path) -> None:
    """Enable WAL journaling once at startup so concurrent readers/writers never thrash."""
    conn = sqlite3.connect(db_path, timeout=_CONNECT_TIMEOUT_SECONDS)
    try:
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute(f"PRAGMA busy_timeout={_BUSY_TIMEOUT_MS};")
    finally:
        conn.close()


@contextmanager
def open_sqlite_connection(db_path: Path) -> Iterator[sqlite3.Connection]:
    """Open a SQLite connection that commits/rolls back and ALWAYS closes on exit."""
    conn = sqlite3.connect(db_path, timeout=_CONNECT_TIMEOUT_SECONDS)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON")
    conn.execute(f"PRAGMA busy_timeout={_BUSY_TIMEOUT_MS};")
    try:
        yield conn
        conn.commit()
    except BaseException:
        conn.rollback()
        raise
    finally:
        conn.close()


def ensure_schema_initialized(
    db_path: Path,
    *,
    default_pin: str = "1234",
    force: bool = False,
) -> bool:
    """Initialize WAL + core SQLite schema once per (path, dev, ino, birthtime) in-process.

    Returns True when initialization ran, False when skipped via in-process fingerprint cache.
    Deleting and recreating a DB file at the same path invalidates the cache automatically.
    """
    db_path.parent.mkdir(parents=True, exist_ok=True)
    if not force:
        fp = _db_fingerprint(db_path)
        if fp is not None and fp in _INITIALIZED_DBS:
            return False

    from qinzi_hub.repository.schema import initialize_database

    with _INIT_LOCK:
        if not force:
            fp = _db_fingerprint(db_path)
            if fp is not None and fp in _INITIALIZED_DBS:
                return False
        enable_sqlite_wal(db_path)
        with open_sqlite_connection(db_path) as conn:
            initialize_database(conn, default_pin=default_pin)
        new_fp = _db_fingerprint(db_path)
        if new_fp is not None:
            _INITIALIZED_DBS.add(new_fp)
        return True

"""Safe SQLite connection lifecycle helpers with WAL initialization and lock timeout."""

from __future__ import annotations

import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

_CONNECT_TIMEOUT_SECONDS = 15.0
_BUSY_TIMEOUT_MS = 5000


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

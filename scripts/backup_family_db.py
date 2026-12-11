#!/usr/bin/env python3
"""WAL-safe online SQLite backup with integrity verification and retention pruning."""

from __future__ import annotations

import argparse
import os
import sqlite3
import sys
import tempfile
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

SHANGHAI_TZ = ZoneInfo("Asia/Shanghai")


def _verify_sqlite_integrity(db_path: Path) -> None:
    conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True, timeout=15.0)
    try:
        row = conn.execute("PRAGMA integrity_check").fetchone()
    finally:
        conn.close()
    if row is None or str(row[0]).lower() != "ok":
        raise RuntimeError(f"Backup integrity check failed: {row!r}")


def backup_sqlite_database(
    source_db: Path,
    backup_dir: Path,
    *,
    prefix: str = "daily",
    retain_days: int = 14,
    min_keep: int = 7,
    now: datetime | None = None,
) -> tuple[Path, list[Path]]:
    """Create an atomic, verified online SQLite backup and prune expired backups."""
    if not source_db.is_file():
        raise FileNotFoundError(f"Source database does not exist: {source_db}")
    safe_prefix = "".join(ch for ch in prefix if ch.isalnum() or ch in ("-", "_")) or "daily"
    backup_dir.mkdir(parents=True, exist_ok=True)

    ts = (now or datetime.now(SHANGHAI_TZ)).strftime("%Y%m%d-%H%M%S")
    target = backup_dir / f"{safe_prefix}-{ts}.db"
    suffix = 1
    while target.exists():
        target = backup_dir / f"{safe_prefix}-{ts}-{suffix}.db"
        suffix += 1

    fd, tmp_name = tempfile.mkstemp(prefix=f".{safe_prefix}-", suffix=".tmp", dir=backup_dir)
    os.close(fd)
    tmp_path = Path(tmp_name)
    try:
        os.chmod(tmp_path, 0o600)
        src = sqlite3.connect(source_db, timeout=30.0)
        dst = sqlite3.connect(tmp_path, timeout=30.0)
        try:
            src.backup(dst)
            dst.execute("PRAGMA journal_mode=DELETE")
            dst.commit()
        finally:
            dst.close()
            src.close()
        _verify_sqlite_integrity(tmp_path)
        os.replace(tmp_path, target)
    except BaseException:
        tmp_path.unlink(missing_ok=True)
        raise
    finally:
        for sidecar in (f"{tmp_path}-wal", f"{tmp_path}-shm"):
            Path(sidecar).unlink(missing_ok=True)

    pruned = prune_old_backups(
        backup_dir,
        prefix=safe_prefix,
        retain_days=retain_days,
        min_keep=min_keep,
        now=now,
    )
    return target, pruned


def prune_old_backups(
    backup_dir: Path,
    *,
    prefix: str,
    retain_days: int = 14,
    min_keep: int = 7,
    now: datetime | None = None,
) -> list[Path]:
    """Remove backups matching ``{prefix}-*.db`` older than ``retain_days``, keeping ``min_keep``."""
    if retain_days <= 0:
        return []
    candidates = sorted(
        (p for p in backup_dir.glob(f"{prefix}-*.db") if p.is_file()),
        key=lambda p: p.stat().st_mtime,
        reverse=True,
    )
    keep_floor = max(1, min_keep)
    cutoff_ts = ((now or datetime.now(SHANGHAI_TZ)) - timedelta(days=retain_days)).timestamp()
    removed: list[Path] = []
    for idx, path in enumerate(candidates):
        if idx < keep_floor:
            continue
        if path.stat().st_mtime < cutoff_ts:
            path.unlink(missing_ok=True)
            removed.append(path)
    return removed


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Create a verified WAL-safe SQLite backup.")
    parser.add_argument("source_db", type=Path, help="Path to family_learning.db")
    parser.add_argument("backup_dir", type=Path, help="Directory to store backups")
    parser.add_argument("--prefix", default="daily", help="Filename prefix (default: daily)")
    parser.add_argument("--retain-days", type=int, default=14, help="Retention window in days")
    parser.add_argument("--min-keep", type=int, default=7, help="Minimum snapshots to preserve")
    args = parser.parse_args(argv)

    created, pruned = backup_sqlite_database(
        args.source_db,
        args.backup_dir,
        prefix=args.prefix,
        retain_days=args.retain_days,
        min_keep=args.min_keep,
    )
    size_bytes = created.stat().st_size
    print(f"Backup OK: {created} ({size_bytes} bytes, pruned={len(pruned)})")
    return 0


if __name__ == "__main__":
    sys.exit(main())

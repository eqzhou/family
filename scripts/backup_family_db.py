#!/usr/bin/env python3
"""WAL-safe online SQLite backup with integrity verification and retention pruning."""

from __future__ import annotations

import argparse
import os
import sqlite3
import sys
import tarfile
import tempfile
from collections.abc import Mapping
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


def _verify_tar_archive(archive_path: Path, *, expected_count: int) -> int:
    with tarfile.open(archive_path, mode="r:gz") as tf:
        count = sum(1 for _ in tf.getmembers())
    if count != expected_count:
        raise RuntimeError(f"Asset archive member mismatch: expected {expected_count}, got {count}")
    return count


def _safe_prefix_value(prefix: str) -> str:
    return "".join(ch for ch in prefix if ch.isalnum() or ch in ("-", "_")) or "daily"


def _unique_target(backup_dir: Path, stem: str, ext: str, ts: str) -> Path:
    target = backup_dir / f"{stem}-{ts}{ext}"
    suffix = 1
    while target.exists():
        target = backup_dir / f"{stem}-{ts}-{suffix}{ext}"
        suffix += 1
    return target


def _collect_regular_files(root: Path) -> list[tuple[Path, str]]:
    """Return (abs_path, rel_posix) for regular contained files, skipping temp upload files."""
    if not root.is_dir():
        return []
    resolved_root = root.resolve()
    items: list[tuple[Path, str]] = []
    for path in sorted(resolved_root.rglob("*")):
        if path.is_symlink() or not path.is_file():
            continue
        if path.name.startswith(".upload-") and path.name.endswith(".tmp"):
            continue
        try:
            rel = path.resolve().relative_to(resolved_root)
        except ValueError:
            continue
        items.append((path, rel.as_posix()))
    return items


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
    safe_prefix = _safe_prefix_value(prefix)
    backup_dir.mkdir(parents=True, exist_ok=True)

    ts = (now or datetime.now(SHANGHAI_TZ)).strftime("%Y%m%d-%H%M%S")
    target = _unique_target(backup_dir, safe_prefix, ".db", ts)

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


def backup_asset_directories(
    asset_dirs: Mapping[str, Path],
    backup_dir: Path,
    *,
    prefix: str = "daily",
    retain_days: int = 14,
    min_keep: int = 7,
    now: datetime | None = None,
) -> tuple[Path | None, list[Path]]:
    """Archive existing non-empty asset directories into a verified ``.tar.gz`` snapshot."""
    entries: list[tuple[Path, str]] = []
    for label, dir_path in asset_dirs.items():
        safe_label = _safe_prefix_value(label)
        for abs_path, rel_posix in _collect_regular_files(dir_path):
            entries.append((abs_path, f"{safe_label}/{rel_posix}"))
    if not entries:
        return None, []

    safe_prefix = _safe_prefix_value(prefix)
    backup_dir.mkdir(parents=True, exist_ok=True)
    ts = (now or datetime.now(SHANGHAI_TZ)).strftime("%Y%m%d-%H%M%S")
    target = _unique_target(backup_dir, f"{safe_prefix}-assets", ".tar.gz", ts)

    fd, tmp_name = tempfile.mkstemp(prefix=f".{safe_prefix}-assets-", suffix=".tmp", dir=backup_dir)
    os.close(fd)
    tmp_path = Path(tmp_name)
    try:
        os.chmod(tmp_path, 0o600)
        with tarfile.open(tmp_path, mode="w:gz") as tf:
            for abs_path, arcname in entries:
                tf.add(abs_path, arcname=arcname, recursive=False)
        _verify_tar_archive(tmp_path, expected_count=len(entries))
        os.replace(tmp_path, target)
    except BaseException:
        tmp_path.unlink(missing_ok=True)
        raise

    pruned = _prune_matching(
        backup_dir,
        pattern=f"{safe_prefix}-assets-*.tar.gz",
        retain_days=retain_days,
        min_keep=min_keep,
        now=now,
    )
    return target, pruned


def _prune_matching(
    backup_dir: Path,
    *,
    pattern: str,
    retain_days: int = 14,
    min_keep: int = 7,
    now: datetime | None = None,
) -> list[Path]:
    if retain_days <= 0:
        return []
    candidates = sorted(
        (p for p in backup_dir.glob(pattern) if p.is_file()),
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


def prune_old_backups(
    backup_dir: Path,
    *,
    prefix: str,
    retain_days: int = 14,
    min_keep: int = 7,
    now: datetime | None = None,
) -> list[Path]:
    """Remove backups matching ``{prefix}-*.db`` older than ``retain_days``, keeping ``min_keep``."""
    safe_prefix = _safe_prefix_value(prefix)
    return _prune_matching(
        backup_dir,
        pattern=f"{safe_prefix}-*.db",
        retain_days=retain_days,
        min_keep=min_keep,
        now=now,
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Create a verified WAL-safe SQLite backup and optional media/drawings archive."
    )
    parser.add_argument("source_db", type=Path, help="Path to family_learning.db")
    parser.add_argument("backup_dir", type=Path, help="Directory to store backups")
    parser.add_argument("--prefix", default="daily", help="Filename prefix (default: daily)")
    parser.add_argument("--retain-days", type=int, default=14, help="Retention window in days")
    parser.add_argument("--min-keep", type=int, default=7, help="Minimum snapshots to preserve")
    parser.add_argument(
        "--media-dir", type=Path, default=None, help="Private media dir (default: <db_dir>/media)"
    )
    parser.add_argument(
        "--drawings-dir",
        type=Path,
        default=None,
        help="Saved drawings dir (default: <db_dir>/drawings)",
    )
    parser.add_argument(
        "--skip-assets", action="store_true", help="Back up SQLite database only without asset archive"
    )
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

    if not args.skip_assets:
        media_dir = args.media_dir or (args.source_db.parent / "media")
        drawings_dir = args.drawings_dir or (args.source_db.parent / "drawings")
        asset_archive, asset_pruned = backup_asset_directories(
            {"media": media_dir, "drawings": drawings_dir},
            args.backup_dir,
            prefix=args.prefix,
            retain_days=args.retain_days,
            min_keep=args.min_keep,
        )
        if asset_archive is not None:
            print(
                f"Assets Backup OK: {asset_archive} "
                f"({asset_archive.stat().st_size} bytes, pruned={len(asset_pruned)})"
            )
        else:
            print("Assets Backup skipped: no media/drawings files found")
    return 0


if __name__ == "__main__":
    sys.exit(main())

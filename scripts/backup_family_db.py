#!/usr/bin/env python3
"""WAL-safe online SQLite + media/drawings backup with manifest verification and retention."""

from __future__ import annotations

import argparse
import importlib.util
import json
import os
import sqlite3
import sys
import tempfile
from collections.abc import Mapping
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

SHANGHAI_TZ = ZoneInfo("Asia/Shanghai")


def _load_verify_module() -> Any:
    helper_path = Path(__file__).resolve().parent / "backup_verify.py"
    spec = importlib.util.spec_from_file_location("_family_backup_verify", helper_path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Unable to load backup helper: {helper_path}")
    mod = importlib.util.module_from_spec(spec)
    sys.modules["_family_backup_verify"] = mod
    spec.loader.exec_module(mod)
    return mod


_verify = _load_verify_module()
_sha256_file = _verify.sha256_file
verify_backup_restore = _verify.verify_backup_restore


def _safe_prefix_value(prefix: str) -> str:
    return "".join(ch for ch in prefix if ch.isalnum() or ch in ("-", "_")) or "daily"


def _unique_target(backup_dir: Path, stem: str, ext: str, ts: str) -> Path:
    target = backup_dir / f"{stem}-{ts}{ext}"
    suffix = 1
    while target.exists():
        target = backup_dir / f"{stem}-{ts}-{suffix}{ext}"
        suffix += 1
    return target


def _collect_asset_entries(asset_dirs: Mapping[str, Path]) -> list[tuple[Path, str]]:
    entries: list[tuple[Path, str]] = []
    for label, dir_path in asset_dirs.items():
        safe_label = _safe_prefix_value(label)
        for abs_path, rel_posix in _verify.collect_regular_files(dir_path):
            entries.append((abs_path, f"{safe_label}/{rel_posix}"))
    return entries


def _write_manifest(
    backup_dir: Path,
    stem: str,
    safe_prefix: str,
    ref_now: datetime,
    db_path: Path,
    assets_meta: dict[str, object] | None,
) -> Path:
    manifest_path = backup_dir / f"{stem}.manifest.json"
    manifest: dict[str, object] = {
        "version": 1,
        "prefix": safe_prefix,
        "created_at": ref_now.isoformat(timespec="seconds"),
        "db": {
            "filename": db_path.name,
            "size_bytes": db_path.stat().st_size,
            "sha256": _verify.sha256_file(db_path),
        },
        "assets": assets_meta,
    }
    _verify.write_json_atomic(manifest_path, manifest)
    return manifest_path


def backup_sqlite_database(
    source_db: Path,
    backup_dir: Path,
    *,
    prefix: str = "daily",
    retain_days: int = 14,
    min_keep: int = 7,
    now: datetime | None = None,
    include_assets: bool = True,
    media_dir: Path | None = None,
    drawings_dir: Path | None = None,
) -> tuple[Path, list[Path]]:
    """Create an atomic, verified online SQLite (+ optional assets) backup and prune expired files."""
    if not source_db.is_file():
        raise FileNotFoundError(f"Source database does not exist: {source_db}")
    safe_prefix = _safe_prefix_value(prefix)
    backup_dir.mkdir(parents=True, exist_ok=True)

    ref_now = now or datetime.now(SHANGHAI_TZ)
    ts = ref_now.strftime("%Y%m%d-%H%M%S")
    target = _unique_target(backup_dir, safe_prefix, ".db", ts)
    stem = target.name.removesuffix(".db")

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
        _verify.verify_sqlite_integrity(tmp_path)
        os.replace(tmp_path, target)
    except BaseException:
        tmp_path.unlink(missing_ok=True)
        raise
    finally:
        for sidecar in (f"{tmp_path}-wal", f"{tmp_path}-shm"):
            Path(sidecar).unlink(missing_ok=True)

    assets_meta: dict[str, object] | None = None
    if include_assets:
        resolved_media = media_dir or (source_db.parent / "media")
        resolved_drawings = drawings_dir or (source_db.parent / "drawings")
        entries = _collect_asset_entries({"media": resolved_media, "drawings": resolved_drawings})
        if entries:
            archive_path, file_count = _verify.pack_entries_tar_gz(
                entries, backup_dir / f"{stem}.assets.tar.gz"
            )
            assets_meta = {
                "filename": archive_path.name,
                "size_bytes": archive_path.stat().st_size,
                "sha256": _verify.sha256_file(archive_path),
                "file_count": file_count,
            }

    _write_manifest(backup_dir, stem, safe_prefix, ref_now, target, assets_meta)
    pruned = prune_old_backups(
        backup_dir, prefix=safe_prefix, retain_days=retain_days, min_keep=min_keep, now=ref_now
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
    entries = _collect_asset_entries(asset_dirs)
    if not entries:
        return None, []

    safe_prefix = _safe_prefix_value(prefix)
    backup_dir.mkdir(parents=True, exist_ok=True)
    ref_now = now or datetime.now(SHANGHAI_TZ)
    ts = ref_now.strftime("%Y%m%d-%H%M%S")
    target = _unique_target(backup_dir, f"{safe_prefix}-assets", ".tar.gz", ts)
    _verify.pack_entries_tar_gz(entries, target)

    pruned = _prune_matching(
        backup_dir,
        pattern=f"{safe_prefix}-assets-*.tar.gz",
        retain_days=retain_days,
        min_keep=min_keep,
        now=ref_now,
    )
    return target, pruned


def _prune_matching(
    backup_dir: Path,
    *,
    pattern: str,
    retain_days: int = 14,
    min_keep: int = 7,
    now: datetime | None = None,
    remove_companions: bool = False,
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
            if remove_companions and path.name.endswith(".db"):
                stem = path.name.removesuffix(".db")
                (backup_dir / f"{stem}.assets.tar.gz").unlink(missing_ok=True)
                (backup_dir / f"{stem}.manifest.json").unlink(missing_ok=True)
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
    """Remove expired ``{prefix}-*.db`` snapshots and companion archive/manifest files."""
    safe_prefix = _safe_prefix_value(prefix)
    return _prune_matching(
        backup_dir,
        pattern=f"{safe_prefix}-*.db",
        retain_days=retain_days,
        min_keep=min_keep,
        now=now,
        remove_companions=True,
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Create or verify WAL-safe SQLite + asset backups.")
    parser.add_argument("source_db", nargs="?", type=Path, help="Path to family_learning.db")
    parser.add_argument("backup_dir", nargs="?", type=Path, help="Directory to store backups")
    parser.add_argument("--prefix", default="daily", help="Filename prefix (default: daily)")
    parser.add_argument("--retain-days", type=int, default=14, help="Retention window in days")
    parser.add_argument("--min-keep", type=int, default=7, help="Minimum snapshots to preserve")
    parser.add_argument("--media-dir", type=Path, default=None, help="Private media dir")
    parser.add_argument("--drawings-dir", type=Path, default=None, help="Saved drawings dir")
    parser.add_argument(
        "--skip-assets", "--no-assets", dest="skip_assets", action="store_true",
        help="Back up SQLite database only without asset archive",
    )
    parser.add_argument("--verify-restore", type=Path, help="Verify a .db or .manifest.json snapshot")
    args = parser.parse_args(argv)

    if args.verify_restore is not None:
        report = verify_backup_restore(args.verify_restore)
        print(json.dumps(report, ensure_ascii=False, indent=2))
        return 0 if report["ok"] else 1
    if args.source_db is None or args.backup_dir is None:
        parser.error("source_db and backup_dir are required unless --verify-restore is specified")

    ref_now = datetime.now(SHANGHAI_TZ)
    safe_prefix = _safe_prefix_value(args.prefix)
    created, pruned = backup_sqlite_database(
        args.source_db, args.backup_dir, prefix=args.prefix,
        retain_days=args.retain_days, min_keep=args.min_keep, now=ref_now, include_assets=False,
    )
    print(f"Backup OK: {created} ({created.stat().st_size} bytes, pruned={len(pruned)})")

    if not args.skip_assets:
        media_dir = args.media_dir or (args.source_db.parent / "media")
        drawings_dir = args.drawings_dir or (args.source_db.parent / "drawings")
        asset_archive, asset_pruned = backup_asset_directories(
            {"media": media_dir, "drawings": drawings_dir},
            args.backup_dir, prefix=args.prefix,
            retain_days=args.retain_days, min_keep=args.min_keep, now=ref_now,
        )
        if asset_archive is not None:
            stem = created.name.removesuffix(".db")
            file_count = len(_collect_asset_entries({"media": media_dir, "drawings": drawings_dir}))
            assets_meta: dict[str, object] = {
                "filename": asset_archive.name,
                "size_bytes": asset_archive.stat().st_size,
                "sha256": _verify.sha256_file(asset_archive),
                "file_count": file_count,
            }
            _write_manifest(args.backup_dir, stem, safe_prefix, ref_now, created, assets_meta)
            print(
                f"Assets Backup OK: {asset_archive} "
                f"({asset_archive.stat().st_size} bytes, pruned={len(asset_pruned)})"
            )
        else:
            print("Assets Backup skipped: no media/drawings files found")
    return 0


if __name__ == "__main__":
    sys.exit(main())

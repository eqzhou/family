#!/usr/bin/env python3
"""Audit and optionally garbage-collect orphaned private family media rows and files.

Defaults to dry-run mode (read-only audit). Pass ``--delete`` to remove confirmed orphans
older than ``--grace-hours``. Referenced media and dangling DB rows are never deleted.

Usage:
  uv run python scripts/gc_orphan_media.py data/family_learning.db data/media
  uv run python scripts/gc_orphan_media.py data/family_learning.db data/media --grace-hours 48 --delete
"""

from __future__ import annotations

import argparse
import json
import math
import sqlite3
import sys
from dataclasses import asdict, dataclass, field
from datetime import UTC, datetime, timedelta
from pathlib import Path

from qinzi_hub.repository.media_checks import find_referenced_media_ids_in_conn


@dataclass
class OrphanMediaReport:
    """Summary of orphaned DB rows, stray disk files, and dangling metadata records."""

    db_path: str
    media_root: str
    grace_hours: float
    deleted: bool
    orphan_db_rows: list[str] = field(default_factory=list)
    orphan_db_bytes: int = 0
    orphan_disk_files: list[str] = field(default_factory=list)
    orphan_disk_bytes: int = 0
    dangling_db_rows: list[str] = field(default_factory=list)
    skipped_recent_rows: int = 0
    skipped_recent_files: int = 0
    skipped_invalid_paths: int = 0


def _parse_created_at(raw: str) -> datetime | None:
    text = raw.strip()
    if not text:
        return None
    try:
        dt = datetime.fromisoformat(text)
    except ValueError:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def _resolve_contained(root: Path, rel_path: str) -> Path | None:
    if not rel_path or rel_path.startswith("/") or "\\" in rel_path:
        return None
    try:
        candidate = (root / rel_path).resolve()
        candidate.relative_to(root)
    except (OSError, ValueError):
        return None
    return candidate


def _prune_empty_dirs(root: Path) -> None:
    for directory in sorted(root.rglob("*"), key=lambda p: len(p.parts), reverse=True):
        if directory.is_symlink() or not directory.is_dir():
            continue
        try:
            if not any(directory.iterdir()):
                directory.rmdir()
        except OSError:
            continue


def gc_orphan_media(
    db_path: Path,
    media_root: Path,
    *,
    grace_hours: float = 24.0,
    delete: bool = False,
    now: datetime | None = None,
) -> OrphanMediaReport:
    """Scan (and optionally delete) unreferenced media DB rows and stray disk files."""
    if not db_path.is_file():
        raise FileNotFoundError(f"Database does not exist: {db_path}")
    if not math.isfinite(grace_hours) or grace_hours < 0:
        raise ValueError("grace_hours must be finite and non-negative")
    resolved_root = media_root.resolve()
    if delete and (resolved_root != db_path.resolve().parent / "media" or not resolved_root.is_dir()):
        raise ValueError("Deletion requires the application's media directory next to the database")
    ref_now = (now or datetime.now(UTC)).astimezone(UTC)
    cutoff = ref_now - timedelta(hours=grace_hours)
    cutoff_ts = cutoff.timestamp()

    report = OrphanMediaReport(
        db_path=str(db_path),
        media_root=str(resolved_root),
        grace_hours=grace_hours,
        deleted=delete,
    )

    if delete:
        conn = sqlite3.connect(str(db_path), timeout=30.0)
    else:
        conn = sqlite3.connect(f"{db_path.resolve().as_uri()}?mode=ro", uri=True, timeout=30.0)
    conn.row_factory = sqlite3.Row
    try:
        tables = {
            str(r[0]) for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")
        }
        if "family_media" not in tables:
            return report

        rows = conn.execute(
            "SELECT id, user_id, rel_path, byte_size, created_at FROM family_media ORDER BY created_at"
        ).fetchall()

        by_user: dict[str, list[sqlite3.Row]] = {}
        tracked_rel_paths: set[str] = set()
        shared_paths: set[str] = set()
        for row in rows:
            raw_rel = str(row["rel_path"] or "")
            contained = _resolve_contained(resolved_root, raw_rel)
            if contained is None:
                report.skipped_invalid_paths += 1
                continue
            rel_posix = contained.relative_to(resolved_root).as_posix()
            if rel_posix in tracked_rel_paths:
                shared_paths.add(rel_posix)
            tracked_rel_paths.add(rel_posix)
            if rel_posix != raw_rel or not raw_rel.startswith(f"{row['user_id']}/"):
                report.skipped_invalid_paths += 1
                continue
            if not contained.is_file():
                report.dangling_db_rows.append(str(row["id"]))
                continue
            by_user.setdefault(str(row["user_id"]), []).append(row)

        orphan_candidates: list[tuple[str, str, str, int]] = []
        for user_id, user_rows in by_user.items():
            ids = [str(r["id"]) for r in user_rows]
            referenced = find_referenced_media_ids_in_conn(conn, user_id, ids)
            for row in user_rows:
                mid = str(row["id"])
                if mid in referenced or row["rel_path"] in shared_paths:
                    continue
                created = _parse_created_at(str(row["created_at"] or ""))
                if created is None or created > cutoff:
                    report.skipped_recent_rows += 1
                    continue
                orphan_candidates.append((user_id, mid, str(row["rel_path"]), int(row["byte_size"] or 0)))

        paths_to_unlink: list[Path] = []
        if delete and orphan_candidates:
            conn.execute("BEGIN IMMEDIATE")
            for user_id, mid, rel_posix, byte_size in orphan_candidates:
                # Re-check inside the write transaction to guard against concurrent attachment.
                if mid in find_referenced_media_ids_in_conn(conn, user_id, (mid,)):
                    continue
                target = _resolve_contained(resolved_root, rel_posix)
                if target is None or target != resolved_root / rel_posix or not target.is_file():
                    continue
                deleted_row = conn.execute(
                    """DELETE FROM family_media WHERE user_id = ? AND id = ? AND rel_path = ?
                       AND NOT EXISTS (SELECT 1 FROM family_media WHERE rel_path = ? AND id != ?)
                       RETURNING rel_path""",
                    (user_id, mid, rel_posix, rel_posix, mid),
                ).fetchone()
                if deleted_row is None:
                    continue
                report.orphan_db_rows.append(mid)
                report.orphan_db_bytes += byte_size
                paths_to_unlink.append(target)
            conn.commit()
        else:
            for _user_id, mid, _rel_posix, byte_size in orphan_candidates:
                report.orphan_db_rows.append(mid)
                report.orphan_db_bytes += byte_size
    finally:
        conn.close()

    if resolved_root.is_dir():
        for path in sorted(resolved_root.rglob("*")):
            if path.is_symlink() or not path.is_file():
                continue
            contained = _resolve_contained(resolved_root, path.relative_to(resolved_root).as_posix())
            if contained is None:
                report.skipped_invalid_paths += 1
                continue
            rel_posix = contained.relative_to(resolved_root).as_posix()
            if rel_posix in tracked_rel_paths:
                continue
            is_stale_tmp = path.name.startswith(".upload-") and path.name.endswith(".tmp")
            if path.name.startswith(".") and not is_stale_tmp:
                continue
            st = path.stat()
            if st.st_mtime > cutoff_ts:
                report.skipped_recent_files += 1
                continue
            report.orphan_disk_files.append(rel_posix)
            report.orphan_disk_bytes += st.st_size
            if delete:
                paths_to_unlink.append(contained)

    if delete:
        for target in paths_to_unlink:
            target.unlink(missing_ok=True)
        if resolved_root.is_dir():
            _prune_empty_dirs(resolved_root)

    return report


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Audit or delete orphaned private family media.")
    parser.add_argument("db_path", type=Path, help="Path to family_learning.db")
    parser.add_argument("media_root", type=Path, help="Path to data/media directory")
    parser.add_argument(
        "--grace-hours",
        type=float,
        default=24.0,
        help="Minimum age in hours before an orphan is eligible (default: 24)",
    )
    parser.add_argument(
        "--delete",
        action="store_true",
        help="Actually delete eligible orphan rows and files (default: dry-run)",
    )
    parser.add_argument("--json", action="store_true", help="Print report as JSON")
    args = parser.parse_args(argv)

    report = gc_orphan_media(
        args.db_path,
        args.media_root,
        grace_hours=args.grace_hours,
        delete=args.delete,
    )
    if args.json:
        print(json.dumps(asdict(report), ensure_ascii=False, indent=2))
    else:
        mode = "DELETE" if report.deleted else "DRY-RUN"
        print(
            f"[{mode}] orphan_db_rows={len(report.orphan_db_rows)} ({report.orphan_db_bytes} B), "
            f"orphan_disk_files={len(report.orphan_disk_files)} ({report.orphan_disk_bytes} B), "
            f"dangling_db_rows={len(report.dangling_db_rows)}, "
            f"skipped_recent={report.skipped_recent_rows}r/{report.skipped_recent_files}f"
        )
    return 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""WAL-safe online SQLite + media/drawings backup with manifest verification and retention."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import sqlite3
import sys
import tarfile
import tempfile
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

SHANGHAI_TZ = ZoneInfo("Asia/Shanghai")
_ASSET_DIRS = ("media", "drawings")


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _verify_sqlite_integrity(db_path: Path) -> None:
    conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True, timeout=15.0)
    try:
        row = conn.execute("PRAGMA integrity_check").fetchone()
    finally:
        conn.close()
    if row is None or str(row[0]).lower() != "ok":
        raise RuntimeError(f"Backup integrity check failed: {row!r}")


def _pack_assets_archive(data_dir: Path, archive_path: Path) -> tuple[Path, int] | None:
    existing = [(name, data_dir / name) for name in _ASSET_DIRS if (data_dir / name).is_dir()]
    if not existing:
        return None
    fd, tmp_name = tempfile.mkstemp(prefix=".assets-", suffix=".tmp", dir=archive_path.parent)
    os.close(fd)
    tmp_path = Path(tmp_name)
    file_count = 0
    try:
        os.chmod(tmp_path, 0o600)
        with tarfile.open(tmp_path, "w:gz") as tar:
            for dir_name, dir_path in existing:
                for entry in sorted(dir_path.rglob("*")):
                    if not entry.is_file() or entry.name.startswith(".") or entry.name.endswith(".tmp"):
                        continue
                    tar.add(entry, arcname=(Path(dir_name) / entry.relative_to(dir_path)).as_posix(), recursive=False)
                    file_count += 1
        os.replace(tmp_path, archive_path)
    except BaseException:
        tmp_path.unlink(missing_ok=True)
        raise
    return archive_path, file_count


def _write_json_atomic(path: Path, payload: dict[str, object]) -> None:
    fd, tmp_name = tempfile.mkstemp(prefix=".manifest-", suffix=".tmp", dir=path.parent)
    os.close(fd)
    tmp_path = Path(tmp_name)
    try:
        os.chmod(tmp_path, 0o600)
        tmp_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        os.replace(tmp_path, path)
    except BaseException:
        tmp_path.unlink(missing_ok=True)
        raise


def backup_sqlite_database(
    source_db: Path,
    backup_dir: Path,
    *,
    prefix: str = "daily",
    retain_days: int = 14,
    min_keep: int = 7,
    now: datetime | None = None,
    include_assets: bool = True,
) -> tuple[Path, list[Path]]:
    """Create an atomic, verified online SQLite + assets backup and prune expired snapshots."""
    if not source_db.is_file():
        raise FileNotFoundError(f"Source database does not exist: {source_db}")
    safe_prefix = "".join(ch for ch in prefix if ch.isalnum() or ch in ("-", "_")) or "daily"
    backup_dir.mkdir(parents=True, exist_ok=True)

    ref_now = now or datetime.now(SHANGHAI_TZ)
    ts = ref_now.strftime("%Y%m%d-%H%M%S")
    stem = f"{safe_prefix}-{ts}"
    target = backup_dir / f"{stem}.db"
    suffix = 1
    while target.exists():
        stem = f"{safe_prefix}-{ts}-{suffix}"
        target = backup_dir / f"{stem}.db"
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

    assets_meta: dict[str, object] | None = None
    if include_assets:
        packed = _pack_assets_archive(source_db.parent, backup_dir / f"{stem}.assets.tar.gz")
        if packed is not None:
            archive_path, file_count = packed
            assets_meta = {
                "filename": archive_path.name,
                "size_bytes": archive_path.stat().st_size,
                "sha256": _sha256_file(archive_path),
                "file_count": file_count,
            }

    manifest: dict[str, object] = {
        "version": 1,
        "prefix": safe_prefix,
        "created_at": ref_now.isoformat(timespec="seconds"),
        "db": {"filename": target.name, "size_bytes": target.stat().st_size, "sha256": _sha256_file(target)},
        "assets": assets_meta,
    }
    _write_json_atomic(backup_dir / f"{stem}.manifest.json", manifest)
    pruned = prune_old_backups(backup_dir, prefix=safe_prefix, retain_days=retain_days, min_keep=min_keep, now=ref_now)
    return target, pruned


def prune_old_backups(
    backup_dir: Path,
    *,
    prefix: str,
    retain_days: int = 14,
    min_keep: int = 7,
    now: datetime | None = None,
) -> list[Path]:
    """Remove expired `{prefix}-*.db` snapshots and companion archive/manifest files."""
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
            stem = path.name.removesuffix(".db")
            path.unlink(missing_ok=True)
            (backup_dir / f"{stem}.assets.tar.gz").unlink(missing_ok=True)
            (backup_dir / f"{stem}.manifest.json").unlink(missing_ok=True)
            removed.append(path)
    return removed


def _extract_safe_archive(archive_path: Path, dest_dir: Path) -> None:
    root = dest_dir.resolve()
    with tarfile.open(archive_path, "r:gz") as tar:
        for member in tar.getmembers():
            if not member.isfile():
                continue
            target = (root / member.name).resolve()
            try:
                target.relative_to(root)
            except ValueError as exc:
                raise RuntimeError(f"Unsafe archive path: {member.name}") from exc
            target.parent.mkdir(parents=True, exist_ok=True)
            src = tar.extractfile(member)
            if src is not None:
                with src:
                    target.write_bytes(src.read())


def _drawing_exists(extract_root: Path, user_id: str, url: str) -> bool:
    if not url or not url.startswith("/api/drawings/"):
        return True
    name = url.removeprefix("/api/drawings/").split("?", 1)[0].strip()
    if not name or "/" in name or "\\" in name or ".." in name:
        return False
    drawings_root = extract_root / "drawings"
    return (drawings_root / user_id / name).is_file() or (drawings_root / name).is_file()


def _verify_asset_references(db_path: Path, extract_root: Path) -> tuple[int, int, list[str]]:
    errors: list[str] = []
    checked_media = checked_drawings = 0
    conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True, timeout=15.0)
    conn.row_factory = sqlite3.Row
    try:
        tables = {str(r[0]) for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if "family_media" in tables:
            media_root = (extract_root / "media").resolve()
            for row in conn.execute("SELECT id, rel_path FROM family_media"):
                checked_media += 1
                rel = str(row["rel_path"] or "")
                target = (media_root / rel).resolve()
                try:
                    target.relative_to(media_root)
                except ValueError:
                    errors.append(f"Invalid family_media rel_path: {row['id']}")
                    continue
                if not target.is_file():
                    errors.append(f"Missing media file for {row['id']}: {rel}")
        if "stickers" in tables:
            for row in conn.execute("SELECT id, user_id, image_url, sketch_url FROM stickers"):
                uid = str(row["user_id"] or "")
                for col in ("image_url", "sketch_url"):
                    url = str(row[col] or "")
                    if url.startswith("/api/drawings/"):
                        checked_drawings += 1
                        if not _drawing_exists(extract_root, uid, url):
                            errors.append(f"Missing sticker drawing ({row['id']}.{col}): {url}")
        if "storybooks" in tables:
            for row in conn.execute("SELECT id, user_id, payload_json FROM storybooks"):
                uid = str(row["user_id"] or "")
                try:
                    payload = json.loads(str(row["payload_json"] or "{}"))
                except ValueError:
                    errors.append(f"Corrupted storybook JSON: {row['id']}")
                    continue
                for page in payload.get("pages", []) if isinstance(payload, dict) else []:
                    url = str(page.get("image_url") or "") if isinstance(page, dict) else ""
                    if url.startswith("/api/drawings/"):
                        checked_drawings += 1
                        if not _drawing_exists(extract_root, uid, url):
                            errors.append(f"Missing storybook drawing ({row['id']}): {url}")
    finally:
        conn.close()
    return checked_media, checked_drawings, errors


def verify_backup_restore(target_path: Path) -> dict[str, object]:
    """Read-only verification of manifest SHA-256, SQLite integrity, and media/drawing refs."""
    errors: list[str] = []
    manifest_path = (
        target_path
        if target_path.name.endswith(".manifest.json")
        else target_path.parent / f"{target_path.name.removesuffix('.db')}.manifest.json"
    )
    if not manifest_path.is_file():
        return {"ok": False, "errors": [f"Manifest not found: {manifest_path}"]}
    try:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        return {"ok": False, "errors": [f"Invalid manifest JSON: {exc}"]}

    db_meta = manifest.get("db") if isinstance(manifest, dict) else None
    if not isinstance(db_meta, dict) or not db_meta.get("filename"):
        return {"ok": False, "errors": ["Manifest missing db metadata"]}
    db_path = manifest_path.parent / str(db_meta["filename"])
    if not db_path.is_file():
        return {"ok": False, "db_file": db_path.name, "errors": [f"DB backup missing: {db_path}"]}

    if _sha256_file(db_path) != db_meta.get("sha256"):
        errors.append(f"DB SHA-256 mismatch for {db_path.name}")
    if db_path.stat().st_size != db_meta.get("size_bytes"):
        errors.append(f"DB size mismatch for {db_path.name}")
    db_integrity_ok = False
    try:
        _verify_sqlite_integrity(db_path)
        db_integrity_ok = True
    except (RuntimeError, sqlite3.DatabaseError) as exc:
        errors.append(str(exc))
    assets_meta = manifest.get("assets")
    assets_name: str | None = None
    checked_media = checked_drawings = 0
    with tempfile.TemporaryDirectory(prefix="family-restore-verify-") as tmp:
        extract_root = Path(tmp)
        if isinstance(assets_meta, dict) and assets_meta.get("filename"):
            assets_name = str(assets_meta["filename"])
            archive_path = manifest_path.parent / assets_name
            if not archive_path.is_file():
                errors.append(f"Assets archive missing: {archive_path}")
            else:
                if _sha256_file(archive_path) != assets_meta.get("sha256"):
                    errors.append(f"Assets SHA-256 mismatch for {assets_name}")
                if archive_path.stat().st_size != assets_meta.get("size_bytes"):
                    errors.append(f"Assets size mismatch for {assets_name}")
                try:
                    _extract_safe_archive(archive_path, extract_root)
                except (RuntimeError, tarfile.TarError, OSError) as exc:
                    errors.append(f"Assets extraction failed: {exc}")
        if db_integrity_ok:
            checked_media, checked_drawings, ref_errors = _verify_asset_references(db_path, extract_root)
            errors.extend(ref_errors)

    return {
        "ok": len(errors) == 0,
        "manifest": manifest_path.name,
        "db_file": db_path.name,
        "assets_file": assets_name,
        "checked_media": checked_media,
        "checked_drawings": checked_drawings,
        "errors": errors,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Create or verify WAL-safe SQLite + asset backups.")
    parser.add_argument("source_db", nargs="?", type=Path, help="Path to family_learning.db")
    parser.add_argument("backup_dir", nargs="?", type=Path, help="Directory to store backups")
    parser.add_argument("--prefix", default="daily", help="Filename prefix (default: daily)")
    parser.add_argument("--retain-days", type=int, default=14, help="Retention window in days")
    parser.add_argument("--min-keep", type=int, default=7, help="Minimum snapshots to preserve")
    parser.add_argument("--no-assets", action="store_true", help="Skip media/drawings archive")
    parser.add_argument("--verify-restore", type=Path, help="Verify a .db or .manifest.json snapshot")
    args = parser.parse_args(argv)

    if args.verify_restore is not None:
        report = verify_backup_restore(args.verify_restore)
        print(json.dumps(report, ensure_ascii=False, indent=2))
        return 0 if report["ok"] else 1
    if args.source_db is None or args.backup_dir is None:
        parser.error("source_db and backup_dir are required unless --verify-restore is specified")

    created, pruned = backup_sqlite_database(
        args.source_db, args.backup_dir, prefix=args.prefix,
        retain_days=args.retain_days, min_keep=args.min_keep, include_assets=not args.no_assets,
    )
    print(f"Backup OK: {created} ({created.stat().st_size} bytes, pruned={len(pruned)})")
    return 0


if __name__ == "__main__":
    sys.exit(main())

"""Verification and safe asset-packing helpers for ``scripts/backup_family_db.py``."""

from __future__ import annotations

import hashlib
import json
import os
import sqlite3
import tarfile
import tempfile
from pathlib import Path


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


def verify_sqlite_integrity(db_path: Path) -> None:
    conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True, timeout=15.0)
    try:
        row = conn.execute("PRAGMA integrity_check").fetchone()
    finally:
        conn.close()
    if row is None or str(row[0]).lower() != "ok":
        raise RuntimeError(f"Backup integrity check failed: {row!r}")


def verify_tar_archive(archive_path: Path, *, expected_count: int) -> int:
    with tarfile.open(archive_path, mode="r:gz") as tf:
        count = sum(1 for _ in tf.getmembers())
    if count != expected_count:
        raise RuntimeError(f"Asset archive member mismatch: expected {expected_count}, got {count}")
    return count


def collect_regular_files(root: Path) -> list[tuple[Path, str]]:
    """Return ``(abs_path, rel_posix)`` for regular contained files, skipping symlinks/temp files."""
    if not root.is_dir():
        return []
    resolved_root = root.resolve()
    items: list[tuple[Path, str]] = []
    for path in sorted(resolved_root.rglob("*")):
        if path.is_symlink() or not path.is_file():
            continue
        if path.name.startswith(".") or path.name.endswith(".tmp"):
            continue
        try:
            rel = path.resolve().relative_to(resolved_root)
        except ValueError:
            continue
        items.append((path, rel.as_posix()))
    return items


def write_json_atomic(path: Path, payload: dict[str, object]) -> None:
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


def pack_entries_tar_gz(entries: list[tuple[Path, str]], archive_path: Path) -> tuple[Path, int]:
    """Atomically pack ``(abs_path, arcname)`` entries into a verified ``0600`` ``.tar.gz``."""
    fd, tmp_name = tempfile.mkstemp(prefix=".assets-", suffix=".tmp", dir=archive_path.parent)
    os.close(fd)
    tmp_path = Path(tmp_name)
    try:
        os.chmod(tmp_path, 0o600)
        with tarfile.open(tmp_path, mode="w:gz") as tf:
            for abs_path, arcname in entries:
                tf.add(abs_path, arcname=arcname, recursive=False)
        count = verify_tar_archive(tmp_path, expected_count=len(entries))
        os.replace(tmp_path, archive_path)
    except BaseException:
        tmp_path.unlink(missing_ok=True)
        raise
    return archive_path, count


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

    if sha256_file(db_path) != db_meta.get("sha256"):
        errors.append(f"DB SHA-256 mismatch for {db_path.name}")
    if db_path.stat().st_size != db_meta.get("size_bytes"):
        errors.append(f"DB size mismatch for {db_path.name}")

    db_integrity_ok = False
    try:
        verify_sqlite_integrity(db_path)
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
                if sha256_file(archive_path) != assets_meta.get("sha256"):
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

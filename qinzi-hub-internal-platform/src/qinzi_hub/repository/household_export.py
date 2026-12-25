"""Tenant-isolated, read-only household data ZIP archive exporter."""

from __future__ import annotations

import hashlib
import json
import os
import re
import sqlite3
import tempfile
import zipfile
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import quote

EXPORT_FORMAT_VERSION = "1.0"

EXCLUDED_TABLES = frozenset(
    {
        "users",
        "auth_sessions",
        "invite_codes",
        "rate_limit_attempts",
        "schema_migrations",
    }
)

_SAFE_IDENT_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
_SENSITIVE_KEY_TOKENS = ("pin", "hash", "secret", "token")
_SENSITIVE_COL_TOKENS = ("password_hash", "token_hash", "pin_hash")
_REDACTION_NOTICE = (
    "本导出归档仅包含当前登录家庭账号的数据与私有文件，"
    "已剔除登录密码哈希、家长 PIN 哈希、会话令牌及系统安全表。"
)


def _validate_user_id(user_id: str) -> str:
    cleaned = user_id.strip()
    if (
        not cleaned
        or cleaned != user_id
        or "/" in cleaned
        or "\\" in cleaned
        or cleaned == "."
        or ".." in cleaned
        or "\x00" in cleaned
    ):
        raise ValueError("非法的用户标识")
    return cleaned


def _open_readonly_sqlite(db_path: Path) -> sqlite3.Connection:
    resolved = db_path.resolve()
    uri = f"file:{quote(str(resolved), safe='/')}?mode=ro"
    conn = sqlite3.connect(uri, uri=True, timeout=15.0)
    conn.row_factory = sqlite3.Row
    return conn


def _has_symlink_component(root: Path, rel_parts: tuple[str, ...]) -> bool:
    cur = root
    for part in rel_parts:
        cur = cur / part
        if cur.is_symlink():
            return True
    return False


def _resolve_safe_file(root: Path, rel_path: str) -> tuple[Path, str] | None:
    if not rel_path or "\x00" in rel_path or rel_path.startswith(("/", "\\")):
        return None
    normalized = rel_path.replace("\\", "/")
    parts = tuple(p for p in normalized.split("/") if p)
    if not parts or any(part in (".", "..") for part in parts):
        return None
    if parts[-1].endswith(".tmp"):
        return None
    if _has_symlink_component(root, parts):
        return None
    candidate = (root.joinpath(*parts)).resolve()
    try:
        rel_resolved = candidate.relative_to(root)
    except ValueError:
        return None
    if not candidate.is_file():
        return None
    return candidate, rel_resolved.as_posix()


def _serialize_json_bytes(payload: object) -> bytes:
    return (json.dumps(payload, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def _write_archive_entry(
    zf: zipfile.ZipFile,
    arcname: str,
    data: bytes,
    manifest_files: list[dict[str, object]],
    seen_paths: set[str],
) -> None:
    if arcname in seen_paths:
        return
    seen_paths.add(arcname)
    zf.writestr(arcname, data)
    manifest_files.append(
        {
            "path": arcname,
            "byte_size": len(data),
            "sha256": hashlib.sha256(data).hexdigest(),
        }
    )


def _owned_path(user_id: str, rel_path: object) -> bool:
    if not isinstance(rel_path, str) or "\\" in rel_path:
        return False
    parts = rel_path.split("/")
    return len(parts) >= 2 and parts[0] == user_id and not {"", ".", ".."}.intersection(parts)


def _filter_row(table: str, row: sqlite3.Row) -> dict[str, object] | None:
    item = dict(row)
    if table == "family_media" and not _owned_path(item["user_id"], item.get("rel_path")):
        return None
    if table == "user_settings":
        key_lower = str(item.get("key", "")).lower()
        if any(token in key_lower for token in _SENSITIVE_KEY_TOKENS):
            return None
    return {
        col: val
        for col, val in item.items()
        if not any(tok in col.lower() for tok in _SENSITIVE_COL_TOKENS)
    }


def _export_tables(
    conn: sqlite3.Connection,
    user_id: str,
    zf: zipfile.ZipFile,
    manifest_files: list[dict[str, object]],
    seen_paths: set[str],
) -> tuple[dict[str, int], bool]:
    table_counts: dict[str, int] = {}
    has_family_media = False

    profile_row = conn.execute(
        "SELECT id, username, display_name, role, created_at FROM users WHERE id = ?",
        (user_id,),
    ).fetchone()
    profile_payload: dict[str, object] | None = dict(profile_row) if profile_row is not None else None
    _write_archive_entry(
        zf,
        "data/user_profile.json",
        _serialize_json_bytes(profile_payload),
        manifest_files,
        seen_paths,
    )

    table_rows = conn.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
    ).fetchall()
    for trow in table_rows:
        table = str(trow["name"])
        if table in EXCLUDED_TABLES or not _SAFE_IDENT_RE.match(table):
            continue
        col_rows = conn.execute(f'PRAGMA table_info("{table}")').fetchall()
        columns = {str(c["name"]) for c in col_rows}
        if "user_id" not in columns:
            continue
        if table == "family_media" and "rel_path" in columns:
            has_family_media = True
        rows = conn.execute(f'SELECT * FROM "{table}" WHERE user_id = ?', (user_id,)).fetchall()
        exported: list[dict[str, object]] = []
        for row in rows:
            filtered = _filter_row(table, row)
            if filtered is not None:
                exported.append(filtered)
        table_counts[table] = len(exported)
        _write_archive_entry(
            zf,
            f"data/{table}.json",
            _serialize_json_bytes(exported),
            manifest_files,
            seen_paths,
        )

    return table_counts, has_family_media


def _pack_user_media(
    conn: sqlite3.Connection,
    media_dir: Path,
    user_id: str,
    zf: zipfile.ZipFile,
    manifest_files: list[dict[str, object]],
    seen_paths: set[str],
) -> None:
    if not media_dir.exists() or not media_dir.is_dir():
        return
    media_root = media_dir.resolve()
    rows = conn.execute(
        "SELECT rel_path FROM family_media WHERE user_id = ? ORDER BY rel_path",
        (user_id,),
    ).fetchall()
    for row in rows:
        if not _owned_path(user_id, row["rel_path"]):
            continue
        safe = _resolve_safe_file(media_root, str(row["rel_path"]))
        if safe is None:
            continue
        file_path, rel_posix = safe
        _write_archive_entry(
            zf,
            f"media/{rel_posix}",
            file_path.read_bytes(),
            manifest_files,
            seen_paths,
        )


def _pack_user_drawings(
    drawings_dir: Path,
    user_id: str,
    zf: zipfile.ZipFile,
    manifest_files: list[dict[str, object]],
    seen_paths: set[str],
) -> None:
    if not drawings_dir.exists() or not drawings_dir.is_dir():
        return
    drawings_root = drawings_dir.resolve()
    user_dir = drawings_root / user_id
    if user_dir.is_symlink() or not user_dir.is_dir():
        return
    user_root = user_dir.resolve()
    try:
        user_root.relative_to(drawings_root)
    except ValueError:
        return

    for dirpath, dirnames, filenames in os.walk(user_root, followlinks=False):
        current = Path(dirpath)
        dirnames[:] = sorted(
            name for name in dirnames if not (current / name).is_symlink()
        )
        for filename in sorted(filenames):
            if filename.endswith(".tmp"):
                continue
            candidate = current / filename
            if candidate.is_symlink():
                continue
            resolved = candidate.resolve()
            try:
                rel_to_user = resolved.relative_to(user_root)
            except ValueError:
                continue
            if not resolved.is_file():
                continue
            _write_archive_entry(
                zf,
                f"drawings/{user_id}/{rel_to_user.as_posix()}",
                resolved.read_bytes(),
                manifest_files,
                seen_paths,
            )


def build_household_export_zip(
    db_path: Path,
    media_dir: Path,
    drawings_dir: Path,
    user_id: str,
    *,
    dest_zip: Path,
) -> dict[str, object]:
    """Export all tenant-scoped tables, media, and drawings for ``user_id`` into a ZIP."""
    safe_uid = _validate_user_id(user_id)
    dest_zip.parent.mkdir(parents=True, exist_ok=True)
    fd, raw_tmp = tempfile.mkstemp(dir=dest_zip.parent, prefix=".export-", suffix=".zip.tmp")
    os.close(fd)
    tmp_zip = Path(raw_tmp)

    manifest_files: list[dict[str, object]] = []
    seen_paths: set[str] = set()
    exported_at = datetime.now(UTC).isoformat(timespec="seconds").replace("+00:00", "Z")

    try:
        conn = _open_readonly_sqlite(db_path)
        try:
            conn.execute("BEGIN")  # Keep all exported tables on one SQLite snapshot.
            with zipfile.ZipFile(tmp_zip, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
                table_counts, has_family_media = _export_tables(
                    conn, safe_uid, zf, manifest_files, seen_paths
                )
                if has_family_media:
                    _pack_user_media(conn, media_dir, safe_uid, zf, manifest_files, seen_paths)
                _pack_user_drawings(drawings_dir, safe_uid, zf, manifest_files, seen_paths)
                manifest: dict[str, object] = {
                    "format_version": EXPORT_FORMAT_VERSION,
                    "exported_at": exported_at,
                    "user_id": safe_uid,
                    "table_counts": table_counts,
                    "file_count": len(manifest_files),
                    "files": manifest_files,
                    "redaction_notice": _REDACTION_NOTICE,
                }
                zf.writestr("manifest.json", _serialize_json_bytes(manifest))
        finally:
            conn.close()
        os.replace(tmp_zip, dest_zip)
        return manifest
    except Exception:
        tmp_zip.unlink(missing_ok=True)
        raise

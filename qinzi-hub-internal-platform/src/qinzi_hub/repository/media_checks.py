"""Magic-byte checks and cross-table reference counting for private family media."""

from __future__ import annotations

import sqlite3
from collections.abc import Iterable

MAX_USER_MEDIA_FILES = 500
MAX_USER_MEDIA_BYTES = 200 * 1024 * 1024  # 200 MiB per household

# Core qinzi_hub (table_name, column_name) pairs that can reference private media IDs.
MEDIA_REFERENCE_COLUMNS: tuple[tuple[str, str], ...] = (
    ("family_habit_checkins", "photo_url"),
    ("growth_milestones", "media_urls_json"),
    ("growth_milestones", "audio_url"),
    ("stickers", "audio_url"),
    ("bedtime_preferences", "parent_voice_media_id"),
)
_EXTRA_MEDIA_REFERENCE_COLUMNS: list[tuple[str, str]] = []


def register_media_reference_column(table: str, column: str) -> None:
    """Allow companion products to register their own media-referencing table/column."""
    pair = (table, column)
    if pair not in MEDIA_REFERENCE_COLUMNS and pair not in _EXTRA_MEDIA_REFERENCE_COLUMNS:
        _EXTRA_MEDIA_REFERENCE_COLUMNS.append(pair)


def matches_media_magic_bytes(mime_type: str, content: bytes) -> bool:
    """Validate file header magic bytes match the declared image or audio MIME type."""
    if not content:
        return False
    if mime_type == "image/jpeg":
        return content.startswith(b"\xff\xd8\xff")
    if mime_type == "image/png":
        return content.startswith(b"\x89PNG\r\n\x1a\n")
    if mime_type == "image/webp":
        return len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP"
    if mime_type == "audio/webm":
        return content.startswith(b"\x1a\x45\xdf\xa3")
    if mime_type == "audio/mp4":
        return len(content) >= 12 and content[4:8] == b"ftyp"
    if mime_type == "audio/mpeg":
        return content.startswith(b"ID3") or (
            len(content) >= 2 and content[0] == 0xFF and (content[1] & 0xE0) == 0xE0
        )
    if mime_type == "audio/wav":
        return len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WAVE"
    if mime_type == "audio/ogg":
        return content.startswith(b"OggS")
    return False


def _existing_reference_columns(conn: sqlite3.Connection) -> list[tuple[str, str, bool]]:
    existing_tables = {
        str(row[0])
        for row in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'").fetchall()
    }
    cols_cache: dict[str, set[str]] = {}
    available: list[tuple[str, str, bool]] = []
    for table, col in (*MEDIA_REFERENCE_COLUMNS, *_EXTRA_MEDIA_REFERENCE_COLUMNS):
        if table not in existing_tables:
            continue
        cols = cols_cache.get(table)
        if cols is None:
            cols = {str(r[1]) for r in conn.execute(f"PRAGMA table_info({table})").fetchall()}
            cols_cache[table] = cols
        if col in cols:
            available.append((table, col, "child_id" in cols))
    return available


def find_referenced_media_ids_in_conn(
    conn: sqlite3.Connection,
    user_id: str,
    candidate_ids: Iterable[str],
    *,
    exclude_child_id: str | None = None,
) -> set[str]:
    """Return subset of ``candidate_ids`` still referenced by any household record.

    When ``exclude_child_id`` is given, references belonging to that child's own rows
    are ignored while preserving media shared by siblings or household-scoped tables.
    """
    ids = list(dict.fromkeys(cid for cid in candidate_ids if cid))
    if not ids:
        return set()
    referenced: set[str] = set()
    for table, col, has_child_id in _existing_reference_columns(conn):
        if exclude_child_id is not None and has_child_id:
            rows = conn.execute(
                f"SELECT {col} FROM {table} WHERE user_id = ? AND child_id != ? AND {col} IS NOT NULL AND {col} != ''",
                (user_id, exclude_child_id),
            ).fetchall()
        else:
            rows = conn.execute(
                f"SELECT {col} FROM {table} WHERE user_id = ? AND {col} IS NOT NULL AND {col} != ''",
                (user_id,),
            ).fetchall()
        for row in rows:
            raw_val = str(row[0])
            for mid in ids:
                if mid not in referenced and mid in raw_val:
                    referenced.add(mid)
        if len(referenced) == len(ids):
            break
    return referenced


def is_media_id_referenced_in_conn(
    conn: sqlite3.Connection, user_id: str, media_id: str
) -> bool:
    """Return True if ``media_id`` is still referenced by any table for ``user_id``."""
    return media_id in find_referenced_media_ids_in_conn(conn, user_id, (media_id,))

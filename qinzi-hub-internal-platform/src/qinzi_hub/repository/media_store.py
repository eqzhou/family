"""Tenant-isolated private family media metadata store and safe filesystem storage."""

from __future__ import annotations

import logging
import os
import re
import sqlite3
import tempfile
import uuid
from collections.abc import Iterable
from contextlib import AbstractContextManager
from pathlib import Path
from typing import Literal

from pydantic import BaseModel
from qinzi_hub.repository.media_checks import (
    MAX_USER_MEDIA_BYTES,
    MAX_USER_MEDIA_FILES,
    find_referenced_media_ids_in_conn,
    is_media_id_referenced_in_conn,
    matches_media_magic_bytes,
)
from qinzi_hub.repository.schema import initialize_database
from qinzi_hub.repository.sqlite_conn import enable_sqlite_wal, open_sqlite_connection
from qinzi_hub.time_utils import app_now

MediaKind = Literal["photo", "audio", "sketch"]

MAX_IMAGE_BYTES = 5 * 1024 * 1024
MAX_AUDIO_BYTES = 10 * 1024 * 1024

ALLOWED_MEDIA_SPECS: dict[str, tuple[str, int, str]] = {
    "image/jpeg": ("jpg", MAX_IMAGE_BYTES, "image"),
    "image/png": ("png", MAX_IMAGE_BYTES, "image"),
    "image/webp": ("webp", MAX_IMAGE_BYTES, "image"),
    "audio/webm": ("webm", MAX_AUDIO_BYTES, "audio"),
    "audio/mp4": ("mp4", MAX_AUDIO_BYTES, "audio"),
    "audio/mpeg": ("mp3", MAX_AUDIO_BYTES, "audio"),
    "audio/wav": ("wav", MAX_AUDIO_BYTES, "audio"),
    "audio/ogg": ("ogg", MAX_AUDIO_BYTES, "audio"),
}

_SAFE_SEGMENT_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$")
_SAFE_MEDIA_ID_RE = re.compile(r"^med_[a-f0-9]{16}$")


class MediaValidationError(ValueError):
    """Raised when uploaded media violates MIME, size, kind, or path safety checks."""


class MediaTooLargeError(MediaValidationError):
    """Raised when uploaded media exceeds the configured per-MIME size cap."""


class MediaInUseError(MediaValidationError):
    """Raised when deleting media that is still referenced by household records."""


class MediaRecord(BaseModel):
    """Persisted metadata record for a single private family media object."""

    id: str
    user_id: str
    child_id: str
    kind: MediaKind
    mime_type: str
    byte_size: int
    rel_path: str
    caption_zh: str = ""
    created_at: str

    @property
    def url(self) -> str:
        return f"/api/media/{self.id}"


def normalize_mime_type(raw_mime: str | None) -> str:
    """Strip codec parameters (e.g. ``audio/webm;codecs=opus``) and lowercase."""
    if not raw_mime:
        return ""
    return raw_mime.split(";", 1)[0].strip().lower()


def _validate_segment(value: str, label: str) -> str:
    cleaned = value.strip()
    if (
        not cleaned
        or cleaned != value
        or "/" in cleaned
        or "\\" in cleaned
        or ".." in cleaned
        or "\x00" in cleaned
        or not _SAFE_SEGMENT_RE.match(cleaned)
    ):
        raise MediaValidationError(f"非法的 {label}")
    return cleaned


def _validate_media_id(media_id: str) -> str:
    cleaned = media_id.strip()
    if not _SAFE_MEDIA_ID_RE.match(cleaned):
        raise MediaValidationError("非法的媒体编号")
    return cleaned


def _validate_mime_and_bytes(kind: MediaKind, raw_mime: str, content: bytes) -> tuple[str, str]:
    mime = normalize_mime_type(raw_mime)
    spec = ALLOWED_MEDIA_SPECS.get(mime)
    if spec is None:
        raise MediaValidationError(f"不支持的文件类型：{mime or 'unknown'}")
    ext, max_bytes, mime_group = spec
    if kind == "audio" and mime_group != "audio":
        raise MediaValidationError("语音类型仅支持音频文件")
    if kind in ("photo", "sketch") and mime_group != "image":
        raise MediaValidationError("照片或手绘类型仅支持图片文件")
    if not content:
        raise MediaValidationError("上传内容不能为空")
    if len(content) > max_bytes:
        limit_mb = max_bytes // (1024 * 1024)
        raise MediaTooLargeError(f"文件大小超出限制（上限 {limit_mb}MB）")
    if not matches_media_magic_bytes(mime, content):
        raise MediaValidationError("文件内容与声明的类型不匹配，请重新上传")
    return mime, ext


def extract_media_id_from_url(url: str | None) -> str | None:
    """Extract a validated ``med_...`` id from ``/api/media/{id}`` URLs."""
    if not url or not url.startswith("/api/media/"):
        return None
    raw = url.removeprefix("/api/media/").split("?", 1)[0].strip()
    return raw if _SAFE_MEDIA_ID_RE.match(raw) else None


def validate_owned_media_url_in_conn(
    conn: sqlite3.Connection,
    user_id: str,
    child_id: str,
    url: str,
    *,
    allowed_kinds: tuple[MediaKind, ...],
) -> str:
    """Verify a ``/api/media/{id}`` URL belongs to ``(user_id, child_id)`` with allowed kind."""
    cleaned = url.strip()
    if not cleaned:
        return ""
    media_id = extract_media_id_from_url(cleaned)
    if media_id is None:
        raise MediaValidationError("仅支持已上传的家庭私有媒体链接")
    placeholders = ",".join("?" for _ in allowed_kinds)
    row = conn.execute(
        f"""SELECT id FROM family_media
            WHERE user_id = ? AND child_id = ? AND id = ? AND kind IN ({placeholders})""",
        (user_id, child_id, media_id, *allowed_kinds),
    ).fetchone()
    if row is None:
        raise MediaValidationError("引用的媒体文件不存在或无权使用")
    return f"/api/media/{media_id}"


class MediaStore:
    """SQLite + tenant-scoped disk repository for private photos, sketches, and voice notes."""

    def __init__(self, db_path: Path, media_root: Path) -> None:
        self._db_path = db_path
        self._media_root = media_root.resolve()
        self._db_path.parent.mkdir(parents=True, exist_ok=True)
        self._media_root.mkdir(parents=True, exist_ok=True)
        enable_sqlite_wal(self._db_path)
        with self._connect() as conn:
            initialize_database(conn)

    def _connect(self) -> AbstractContextManager[sqlite3.Connection]:
        return open_sqlite_connection(self._db_path)

    def _resolve_contained(self, rel_path: str) -> Path | None:
        candidate = (self._media_root / rel_path).resolve()
        try:
            candidate.relative_to(self._media_root)
        except ValueError:
            return None
        return candidate

    def _safe_unlink(self, rel_path: str) -> None:
        path = self._resolve_contained(rel_path)
        if path is None:
            return
        try:
            if path.is_file():
                path.unlink(missing_ok=True)
        except OSError:
            logging.getLogger(__name__).warning("Unable to delete media file", exc_info=True)

    def save_media(
        self, *, user_id: str, child_id: str, kind: MediaKind,
        mime_type: str, content: bytes, caption_zh: str = "",
    ) -> MediaRecord:
        safe_uid = _validate_segment(user_id, "user_id")
        safe_cid = _validate_segment(child_id, "child_id")
        norm_mime, ext = _validate_mime_and_bytes(kind, mime_type, content)
        media_id = f"med_{uuid.uuid4().hex[:16]}"
        rel_path = f"{safe_uid}/{safe_cid}/{media_id}.{ext}"
        target = self._resolve_contained(rel_path)
        if target is None:
            raise MediaValidationError("媒体保存路径不合法")

        clean_caption = caption_zh.strip()[:120]
        created_at = app_now().isoformat(timespec="seconds")

        with self._connect() as conn:
            if not conn.execute(
                "SELECT 1 FROM children WHERE user_id = ? AND id = ?",
                (user_id, child_id),
            ).fetchone():
                raise KeyError("未找到孩子档案")

        target.parent.mkdir(parents=True, exist_ok=True)
        tmp_path: Path | None = None
        try:
            fd, raw_tmp = tempfile.mkstemp(dir=target.parent, prefix=".upload-", suffix=".tmp")
            tmp_path = Path(raw_tmp)
            with os.fdopen(fd, "wb") as handle:
                handle.write(content)
            os.replace(tmp_path, target)
            tmp_path = None
            with self._connect() as conn:
                conn.execute("BEGIN IMMEDIATE")
                if not conn.execute(
                    "SELECT 1 FROM children WHERE user_id = ? AND id = ?",
                    (user_id, child_id),
                ).fetchone():
                    raise KeyError("未找到孩子档案")
                quota_row = conn.execute(
                    "SELECT COUNT(*), COALESCE(SUM(byte_size), 0) FROM family_media WHERE user_id = ?",
                    (user_id,),
                ).fetchone()
                file_count, total_bytes = int(quota_row[0]), int(quota_row[1])
                if file_count >= MAX_USER_MEDIA_FILES or total_bytes + len(content) > MAX_USER_MEDIA_BYTES:
                    raise MediaTooLargeError("家庭私有媒体空间已达上限，请先清理旧文件")
                conn.execute(
                    """INSERT INTO family_media
                       (id, user_id, child_id, kind, mime_type, byte_size, rel_path, caption_zh, created_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (media_id, user_id, child_id, kind, norm_mime, len(content), rel_path, clean_caption, created_at),
                )
        except Exception:
            if tmp_path is not None:
                tmp_path.unlink(missing_ok=True)
            self._safe_unlink(rel_path)
            raise

        return MediaRecord(
            id=media_id,
            user_id=user_id,
            child_id=child_id,
            kind=kind,
            mime_type=norm_mime,
            byte_size=len(content),
            rel_path=rel_path,
            caption_zh=clean_caption,
            created_at=created_at,
        )

    def get_media(self, user_id: str, media_id: str) -> tuple[MediaRecord, Path] | None:
        try:
            safe_id = _validate_media_id(media_id)
        except MediaValidationError:
            return None
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM family_media WHERE user_id = ? AND id = ?",
                (user_id, safe_id),
            ).fetchone()
        if row is None:
            return None
        record = MediaRecord(**dict(row))
        path = self._resolve_contained(record.rel_path)
        if path is None or not path.is_file():
            return None
        return record, path

    def list_child_media(
        self, user_id: str, child_id: str, *, kind: MediaKind | None = None
    ) -> list[MediaRecord]:
        with self._connect() as conn:
            query = "SELECT * FROM family_media WHERE user_id = ? AND child_id = ?"
            params: tuple[object, ...] = (user_id, child_id)
            if kind is not None:
                query += " AND kind = ?"
                params = (user_id, child_id, kind)
            query += " ORDER BY created_at DESC"
            rows = conn.execute(query, params).fetchall()
        return [MediaRecord(**dict(r)) for r in rows]

    def delete_media(
        self, user_id: str, media_id: str, *, check_references: bool = True
    ) -> bool:
        try:
            safe_id = _validate_media_id(media_id)
        except MediaValidationError:
            return False
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            if check_references and is_media_id_referenced_in_conn(conn, user_id, safe_id):
                raise MediaInUseError("该媒体文件正在被记录使用，请先移除引用")
            row = conn.execute(
                "DELETE FROM family_media WHERE user_id = ? AND id = ? RETURNING rel_path",
                (user_id, safe_id),
            ).fetchone()
        if row is None:
            return False
        self._safe_unlink(str(row["rel_path"]))
        return True

    def delete_media_if_unreferenced(self, user_id: str, media_ids: Iterable[str]) -> list[str]:
        """Delete only those ``media_ids`` belonging to ``user_id`` with zero remaining refs."""
        valid_ids = list(dict.fromkeys(
            mid for raw in media_ids if (mid := extract_media_id_from_url(f"/api/media/{raw.strip()}"))
        ))
        if not valid_ids:
            return []
        deleted_ids: list[str] = []
        rel_paths: list[str] = []
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            still_used = find_referenced_media_ids_in_conn(conn, user_id, valid_ids)
            for mid in valid_ids:
                if mid in still_used:
                    continue
                row = conn.execute(
                    "DELETE FROM family_media WHERE user_id = ? AND id = ? RETURNING rel_path", (user_id, mid)
                ).fetchone()
                if row is not None:
                    deleted_ids.append(mid)
                    rel_paths.append(str(row["rel_path"]))
        for rel_path in rel_paths:
            self._safe_unlink(rel_path)
        return deleted_ids

    def list_child_rel_paths(self, user_id: str, child_id: str) -> list[str]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT rel_path FROM family_media WHERE user_id = ? AND child_id = ?", (user_id, child_id)
            ).fetchall()
        return [str(r["rel_path"]) for r in rows]

    def delete_rel_paths(self, rel_paths: list[str]) -> None:
        for rel_path in rel_paths:
            self._safe_unlink(rel_path)

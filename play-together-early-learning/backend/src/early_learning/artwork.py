"""User-isolated file handling for generated drawings and storybook illustrations."""

from __future__ import annotations

import logging
import re
from pathlib import Path

_SAFE_FILENAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$")
_SAFE_USER_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$")


class DrawingCreationError(Exception):
    """Raised when live AI image rendering fails so broken placeholders never pollute the book."""


def validate_safe_filename(filename: str) -> str:
    """Ensure drawing filename is a single safe path segment without traversal or hidden dots."""
    if not filename or filename != filename.strip():
        raise ValueError("Invalid drawing filename")
    if "/" in filename or "\\" in filename or "\x00" in filename or ".." in filename:
        raise ValueError("Invalid drawing filename")
    if not _SAFE_FILENAME_RE.match(filename):
        raise ValueError("Invalid drawing filename")
    return filename


def validate_safe_user_id(user_id: str) -> str:
    """Ensure user_id is a single safe directory segment without traversal."""
    if not user_id or user_id != user_id.strip():
        raise ValueError("Invalid user_id for drawing storage")
    if "/" in user_id or "\\" in user_id or "\x00" in user_id or ".." in user_id:
        raise ValueError("Invalid user_id for drawing storage")
    if not _SAFE_USER_ID_RE.match(user_id):
        raise ValueError("Invalid user_id for drawing storage")
    return user_id


def drawing_api_url(filename: str) -> str:
    """Build canonical authenticated API URL for a drawing filename."""
    safe_name = validate_safe_filename(filename)
    return f"/api/drawings/{safe_name}"


def save_user_drawing_file(
    drawings_dir: Path,
    *,
    user_id: str,
    filename: str,
    content: bytes,
) -> tuple[Path, str]:
    """Persist drawing bytes strictly inside ``drawings_dir/{user_id}/{filename}``."""
    safe_uid = validate_safe_user_id(user_id)
    safe_name = validate_safe_filename(filename)
    base_dir = drawings_dir.resolve()
    user_dir = (base_dir / safe_uid).resolve()
    if user_dir.parent != base_dir:
        raise ValueError("Resolved user drawing directory escaped base directory")
    target = (user_dir / safe_name).resolve()
    if target.parent != user_dir:
        raise ValueError("Resolved drawing path escaped user directory")
    try:
        user_dir.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content)
    except OSError as exc:
        raise DrawingCreationError("画作保存失败，请稍后重试") from exc
    return target, drawing_api_url(safe_name)


def resolve_user_drawing_path(
    drawings_dir: Path,
    *,
    user_id: str,
    filename: str,
    allow_legacy_root_fallback: bool = False,
) -> Path | None:
    """Resolve a drawing file for ``user_id`` with optional read-only legacy root fallback."""
    safe_uid = validate_safe_user_id(user_id)
    safe_name = validate_safe_filename(filename)
    base_dir = drawings_dir.resolve()
    user_dir = (base_dir / safe_uid).resolve()
    if user_dir.parent != base_dir:
        raise ValueError("Resolved user drawing directory escaped base directory")

    candidate = (user_dir / safe_name).resolve()
    if candidate.parent == user_dir and candidate.is_file():
        return candidate

    if allow_legacy_root_fallback:
        legacy_candidate = (base_dir / safe_name).resolve()
        if legacy_candidate.parent == base_dir and legacy_candidate.is_file():
            return legacy_candidate

    return None


def _extract_filename_from_url(url: str | None) -> str | None:
    if not url or not url.startswith("/api/drawings/"):
        return None
    raw_name = url.removeprefix("/api/drawings/").split("?", 1)[0].strip()
    try:
        return validate_safe_filename(raw_name)
    except ValueError:
        return None


def remove_owned_drawing_file(
    drawings_dir: Path | None,
    url: str | None,
    *,
    user_id: str | None = None,
    allow_legacy_root: bool = False,
) -> None:
    """Safely delete a local drawing file owned under ``drawings_dir`` (or user subdir)."""
    if drawings_dir is None:
        return
    filename = _extract_filename_from_url(url)
    if filename is None:
        return
    try:
        base_dir = drawings_dir.resolve()
        if user_id is not None:
            safe_uid = validate_safe_user_id(user_id)
            user_dir = (base_dir / safe_uid).resolve()
            if user_dir.parent != base_dir:
                return
            candidate = (user_dir / filename).resolve()
            if candidate.parent == user_dir and candidate.is_file():
                candidate.unlink(missing_ok=True)
                return
            if not allow_legacy_root:
                return

        legacy_candidate = (base_dir / filename).resolve()
        if legacy_candidate.parent == base_dir and legacy_candidate.is_file():
            legacy_candidate.unlink(missing_ok=True)
    except (OSError, ValueError):
        logging.getLogger(__name__).warning("Unable to remove drawing file", exc_info=True)

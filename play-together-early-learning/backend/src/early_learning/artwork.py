"""Shared file handling for generated drawings and storybook illustrations."""

from pathlib import Path


class DrawingCreationError(Exception):
    """Raised when live AI image rendering fails so broken placeholders never pollute the book."""


def remove_owned_drawing_file(drawings_dir: Path | None, url: str | None) -> None:
    """Safely delete a local drawing file owned under drawings_dir (ignores external/data URLs)."""
    if drawings_dir is None or not url or not url.startswith("/api/drawings/"):
        return
    filename = url.removeprefix("/api/drawings/").split("?", 1)[0].strip()
    if not filename or "/" in filename or "\\" in filename or ".." in filename:
        return
    try:
        base_dir = drawings_dir.resolve()
        candidate = (base_dir / filename).resolve()
        if candidate.parent == base_dir and candidate.is_file():
            candidate.unlink(missing_ok=True)
    except OSError:
        pass

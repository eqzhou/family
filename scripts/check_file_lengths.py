#!/usr/bin/env python3
"""Enforce single-file line-count ceiling (<= 350 lines) across tracked source files."""

from __future__ import annotations

import argparse
import subprocess
import sys
from pathlib import Path

DEFAULT_MAX_LINES = 350
SOURCE_EXTENSIONS = frozenset({".py", ".ts", ".tsx", ".mjs", ".js", ".css", ".sh"})
EXCLUDED_DIRS = frozenset(
    {"dist", "node_modules", ".venv", "__pycache__", "tests", ".gemini-task", ".git"}
)


def _iter_tracked_files(repo_root: Path) -> list[Path]:
    """Return git-tracked files (excluding untracked/ignored files), falling back to rglob."""
    try:
        proc = subprocess.run(
            ["git", "ls-files", "-z"],
            cwd=repo_root,
            capture_output=True,
            check=True,
        )
        raw = proc.stdout.decode("utf-8", errors="surrogateescape")
        return [repo_root / rel for rel in raw.split("\0") if rel]
    except (OSError, subprocess.CalledProcessError):
        return [p for p in repo_root.rglob("*") if p.is_file()]


def _should_check(path: Path, repo_root: Path) -> bool:
    if path.suffix.lower() not in SOURCE_EXTENSIONS:
        return False
    try:
        rel_parts = path.relative_to(repo_root).parts
    except ValueError:
        return False
    if any(part in EXCLUDED_DIRS for part in rel_parts):
        return False
    return path.is_file()


def check_file_lengths(
    repo_root: Path, *, max_lines: int = DEFAULT_MAX_LINES
) -> tuple[int, list[tuple[str, int]], tuple[str, int] | None]:
    checked = 0
    violations: list[tuple[str, int]] = []
    tallest: tuple[str, int] | None = None

    for path in sorted(_iter_tracked_files(repo_root)):
        if not _should_check(path, repo_root):
            continue
        checked += 1
        rel = path.relative_to(repo_root).as_posix()
        with path.open("rb") as handle:
            line_count = sum(1 for _ in handle)
        if tallest is None or line_count > tallest[1]:
            tallest = (rel, line_count)
        if line_count > max_lines:
            violations.append((rel, line_count))

    violations.sort(key=lambda item: (-item[1], item[0]))
    return checked, violations, tallest


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Check tracked source files are <= max lines.")
    parser.add_argument(
        "--max-lines",
        type=int,
        default=DEFAULT_MAX_LINES,
        help=f"Maximum allowed lines per file (default: {DEFAULT_MAX_LINES})",
    )
    parser.add_argument(
        "--root",
        type=Path,
        default=Path(__file__).resolve().parents[1],
        help="Repository root directory",
    )
    args = parser.parse_args(argv)

    checked, violations, tallest = check_file_lengths(args.root, max_lines=args.max_lines)
    if violations:
        print(
            f"FAIL: {len(violations)} of {checked} source files exceed {args.max_lines} lines:",
            file=sys.stderr,
        )
        for rel, count in violations:
            print(f"  {count:4d} lines  {rel}", file=sys.stderr)
        return 1

    tallest_note = f", max={tallest[0]} ({tallest[1]} lines)" if tallest else ""
    print(f"OK: {checked} source files checked (limit={args.max_lines}{tallest_note})")
    return 0


if __name__ == "__main__":
    sys.exit(main())

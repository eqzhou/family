"""Tests for asset directory backups and orphan private media garbage collection."""

from __future__ import annotations

import importlib.util
import os
import sqlite3
import sys
import tarfile
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import pytest
from qinzi_hub.repository.media_store import MediaStore
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository

_PNG_BYTES = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32


def _load_script(name: str) -> Any:
    repo_root = Path(__file__).resolve().parents[3]
    spec = importlib.util.spec_from_file_location(name, repo_root / "scripts" / f"{name}.py")
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    sys.modules[name] = mod
    spec.loader.exec_module(mod)
    return mod


def test_backup_family_db_archives_media_and_drawings_and_prunes(tmp_path: Path) -> None:
    mod = _load_script("backup_family_db")
    data_dir = tmp_path / "data"
    media_dir = data_dir / "media" / "usr_1" / "c1"
    drawings_dir = data_dir / "drawings"
    media_dir.mkdir(parents=True)
    drawings_dir.mkdir(parents=True)

    db_path = data_dir / "family_learning.db"
    SQLiteLearnerRepository(db_path)

    photo = media_dir / "med_0123456789abcdef.png"
    photo.write_bytes(_PNG_BYTES)
    tmp_upload = media_dir / ".upload-inflight.tmp"
    tmp_upload.write_bytes(b"partial")
    sketch = drawings_dir / "drawing-1.png"
    sketch.write_bytes(_PNG_BYTES)

    outside = tmp_path / "secret.txt"
    outside.write_text("nope", encoding="utf-8")
    (media_dir / "escape.png").symlink_to(outside)

    backup_dir = tmp_path / "backups"
    backup_dir.mkdir()
    now = datetime(2026, 12, 24, 3, 0, tzinfo=UTC)
    for i in range(3):
        old_tar = backup_dir / f"daily-assets-2026110{i}-030000.tar.gz"
        old_tar.write_bytes(b"old")
        old_ts = (now - timedelta(days=25 - i)).timestamp()
        os.utime(old_tar, (old_ts, old_ts))

    rc = mod.main(
        [
            str(db_path),
            str(backup_dir),
            "--prefix",
            "daily",
            "--retain-days",
            "14",
            "--min-keep",
            "2",
        ]
    )
    assert rc == 0

    db_snaps = list(backup_dir.glob("daily-*.db"))
    asset_snaps = list(backup_dir.glob("daily-assets-*.tar.gz"))
    assert len(db_snaps) == 1
    assert len(asset_snaps) == 2  # newly created + 1 kept by min_keep=2

    newest = max(asset_snaps, key=lambda p: p.stat().st_mtime)
    with tarfile.open(newest, mode="r:gz") as tf:
        names = set(tf.getnames())
    assert "media/usr_1/c1/med_0123456789abcdef.png" in names
    assert "drawings/drawing-1.png" in names
    assert all(".upload-inflight.tmp" not in n for n in names)
    assert all("escape.png" not in n for n in names)


def test_backup_asset_directories_skips_when_empty(tmp_path: Path) -> None:
    mod = _load_script("backup_family_db")
    empty_media = tmp_path / "media"
    empty_media.mkdir()
    created, pruned = mod.backup_asset_directories(
        {"media": empty_media}, tmp_path / "backups", prefix="daily"
    )
    assert created is None
    assert pruned == []


def test_gc_orphan_media_dry_run_grace_period_and_delete(tmp_path: Path) -> None:
    gc_mod = _load_script("gc_orphan_media")
    db_path = tmp_path / "data" / "family_learning.db"
    media_root = tmp_path / "data" / "media"
    repo = SQLiteLearnerRepository(db_path)
    child = repo.create_child("usr_g", display_name="苗苗", age_years=5, mode="explorer")
    store = MediaStore(db_path, media_root)

    ref_rec = store.save_media(
        user_id="usr_g",
        child_id=child.id,
        kind="photo",
        mime_type="image/png",
        content=_PNG_BYTES,
    )
    old_orphan = store.save_media(
        user_id="usr_g",
        child_id=child.id,
        kind="photo",
        mime_type="image/png",
        content=_PNG_BYTES,
    )
    recent_orphan = store.save_media(
        user_id="usr_g",
        child_id=child.id,
        kind="photo",
        mime_type="image/png",
        content=_PNG_BYTES,
    )
    dangling = store.save_media(
        user_id="usr_g",
        child_id=child.id,
        kind="photo",
        mime_type="image/png",
        content=_PNG_BYTES,
    )

    # Remove dangling file on disk and reference both ref_rec and dangling in milestones.
    (media_root / dangling.rel_path).unlink()
    now = datetime(2026, 12, 24, 12, 0, tzinfo=UTC)
    old_iso = (now - timedelta(hours=72)).isoformat()
    recent_iso = (now - timedelta(hours=2)).isoformat()
    old_ts = (now - timedelta(hours=72)).timestamp()

    with sqlite3.connect(db_path) as conn:
        conn.execute(
            "UPDATE family_media SET created_at = ? WHERE id IN (?, ?, ?)",
            (old_iso, ref_rec.id, old_orphan.id, dangling.id),
        )
        conn.execute(
            "UPDATE family_media SET created_at = ? WHERE id = ?",
            (recent_iso, recent_orphan.id),
        )
        conn.execute(
            """INSERT INTO growth_milestones
               (id, user_id, child_id, category, title_zh, note_zh, icon_key, happened_date, media_urls_json, created_at)
               VALUES ('ms_1', 'usr_g', ?, 'outing', '出游', '', 'star', '2026-12-20', ?, ?)""",
            (child.id, f'["{ref_rec.url}", "{dangling.url}"]', old_iso),
        )
        conn.commit()

    stray_file = media_root / "usr_g" / child.id / "stray_old.png"
    stray_file.write_bytes(_PNG_BYTES)
    os.utime(stray_file, (old_ts, old_ts))

    stale_tmp = media_root / "usr_g" / child.id / ".upload-stale.tmp"
    stale_tmp.write_bytes(b"tmp")
    os.utime(stale_tmp, (old_ts, old_ts))

    dry_report = gc_mod.gc_orphan_media(db_path, media_root, grace_hours=24.0, delete=False, now=now)
    assert dry_report.orphan_db_rows == [old_orphan.id]
    assert set(dry_report.orphan_disk_files) == {
        f"usr_g/{child.id}/stray_old.png",
        f"usr_g/{child.id}/.upload-stale.tmp",
    }
    assert dry_report.dangling_db_rows == [dangling.id]
    assert dry_report.skipped_recent_rows == 1
    assert (media_root / old_orphan.rel_path).is_file()

    del_report = gc_mod.gc_orphan_media(db_path, media_root, grace_hours=24.0, delete=True, now=now)
    assert del_report.deleted is True
    assert del_report.orphan_db_rows == [old_orphan.id]
    assert not (media_root / old_orphan.rel_path).is_file()
    assert not stray_file.exists()
    assert not stale_tmp.exists()
    assert (media_root / ref_rec.rel_path).is_file()
    assert (media_root / recent_orphan.rel_path).is_file()
    with sqlite3.connect(db_path) as conn:
        remaining = {r[0] for r in conn.execute("SELECT id FROM family_media").fetchall()}
    assert remaining == {ref_rec.id, recent_orphan.id, dangling.id}


def test_gc_orphan_media_handles_special_chars_in_db_path(tmp_path: Path) -> None:
    gc_mod = _load_script("gc_orphan_media")
    special_dir = tmp_path / "family data #1"
    db_path = special_dir / "family_learning.db"
    media_root = special_dir / "media"
    SQLiteLearnerRepository(db_path)
    media_root.mkdir(parents=True)

    dry = gc_mod.gc_orphan_media(db_path, media_root, delete=False)
    assert dry.deleted is False
    assert dry.orphan_db_rows == []
    applied = gc_mod.gc_orphan_media(db_path, media_root, delete=True)
    assert applied.deleted is True
    assert applied.orphan_db_rows == []


def test_gc_preserves_unreferenced_dangling_rows_and_rejects_wrong_root(tmp_path: Path) -> None:
    gc = _load_script("gc_orphan_media").gc_orphan_media
    db = tmp_path / "family.db"
    media = tmp_path / "media"
    child = SQLiteLearnerRepository(db).create_child("usr_g", display_name="星星", age_years=5, mode="explorer")
    item = MediaStore(db, media).save_media(
        user_id="usr_g", child_id=child.id, kind="photo", mime_type="image/png", content=_PNG_BYTES,
    )
    for root in (tmp_path, tmp_path / "missing"):
        with pytest.raises(ValueError):
            gc(db, root, grace_hours=0, delete=True)
    with pytest.raises(ValueError):
        gc(db, media, grace_hours=-1, delete=True)
    with sqlite3.connect(db) as conn:
        conn.execute(
            """INSERT INTO family_media
               SELECT 'duplicate', user_id, child_id, kind, mime_type, byte_size, rel_path, caption_zh, created_at
               FROM family_media WHERE id = ?""", (item.id,),
        )
    assert gc(db, media, grace_hours=0, delete=True).orphan_db_rows == []
    assert (media / item.rel_path).is_file()
    missing = MediaStore(db, media).save_media(
        user_id="usr_g", child_id=child.id, kind="photo", mime_type="image/png", content=_PNG_BYTES,
    )
    (media / missing.rel_path).unlink()
    for delete in (False, True, False):
        report = gc(db, media, grace_hours=0, delete=delete)
        assert report.dangling_db_rows == [missing.id]
        assert not report.orphan_db_rows

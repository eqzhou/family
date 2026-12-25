"""Tests for full SQLite + media/drawings backup, manifest verification, and retention pruning."""

from __future__ import annotations

import importlib.util
import json
import os
import sqlite3
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from qinzi_hub.repository.schema import initialize_database


def _load_backup_module():
    repo_root = Path(__file__).resolve().parents[2]
    spec = importlib.util.spec_from_file_location(
        "backup_family_db", repo_root / "scripts" / "backup_family_db.py"
    )
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _seed_db_with_assets(data_dir: Path) -> Path:
    db_path = data_dir / "family_learning.db"
    conn = sqlite3.connect(db_path)
    initialize_database(conn)
    conn.execute("PRAGMA journal_mode=WAL")
    uid = "usr_test123456"
    cid = "chd_test123456"

    media_file = data_dir / "media" / uid / cid / "med_0011223344556677.png"
    media_file.parent.mkdir(parents=True, exist_ok=True)
    media_file.write_bytes(b"\x89PNG\r\n\x1a\n" + b"\x00" * 16)
    (media_file.parent / ".upload-partial.tmp").write_bytes(b"ignored")

    drawing_file = data_dir / "drawings" / uid / "sticker_a.webp"
    drawing_file.parent.mkdir(parents=True, exist_ok=True)
    drawing_file.write_bytes(b"RIFF\x00\x00\x00\x00WEBP")

    book_file = data_dir / "drawings" / uid / "page1.webp"
    book_file.write_bytes(b"RIFF\x00\x00\x00\x00WEBP")

    conn.execute(
        """INSERT INTO family_media
           (id, user_id, child_id, kind, mime_type, byte_size, rel_path, caption_zh, created_at)
           VALUES (?, ?, ?, 'photo', 'image/png', 24, ?, '', '2026-12-20T10:00:00')""",
        ("med_0011223344556677", uid, cid, f"{uid}/{cid}/med_0011223344556677.png"),
    )
    conn.execute(
        """INSERT INTO stickers
           (user_id, id, child_id, english_phrase, icon_key, color_hex, quantity, image_url, created_at)
           VALUES (?, 'stk_1', ?, 'yellow duck', 'duck', '#FFD166', 1, '/api/drawings/sticker_a.webp', '2026-12-20T10:00:00')""",
        (uid, cid),
    )
    book_payload = json.dumps({"pages": [{"page_number": 1, "image_url": "/api/drawings/page1.webp"}]})
    conn.execute(
        """INSERT INTO storybooks (user_id, id, child_id, created_at, payload_json)
           VALUES (?, 'book_1', ?, '2026-12-20T10:00:00', ?)""",
        (uid, cid, book_payload),
    )
    conn.commit()
    conn.close()
    return db_path


def test_backup_and_verify_restore_with_media_and_drawings(tmp_path: Path) -> None:
    mod = _load_backup_module()
    data_dir = tmp_path / "data"
    data_dir.mkdir()
    db_path = _seed_db_with_assets(data_dir)
    backup_dir = tmp_path / "backups"

    created, pruned = mod.backup_sqlite_database(db_path, backup_dir, prefix="pre-release")
    assert created.is_file()
    assert pruned == []

    stem = created.name.removesuffix(".db")
    archive = backup_dir / f"{stem}.assets.tar.gz"
    manifest_path = backup_dir / f"{stem}.manifest.json"
    assert archive.is_file()
    assert manifest_path.is_file()

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    assert manifest["assets"]["file_count"] == 3  # .upload-partial.tmp excluded

    # Verify via both .db path and .manifest.json path
    report_from_db = mod.verify_backup_restore(created)
    assert report_from_db["ok"] is True
    assert report_from_db["checked_media"] == 1
    assert report_from_db["checked_drawings"] == 2
    assert mod.main(["--verify-restore", str(manifest_path)]) == 0


def test_backup_without_asset_dirs_skips_archive_cleanly(tmp_path: Path) -> None:
    mod = _load_backup_module()
    db_path = tmp_path / "family_learning.db"
    conn = sqlite3.connect(db_path)
    initialize_database(conn)
    conn.commit()
    conn.close()

    backup_dir = tmp_path / "backups"
    created, _ = mod.backup_sqlite_database(db_path, backup_dir, prefix="daily")
    stem = created.name.removesuffix(".db")
    assert not (backup_dir / f"{stem}.assets.tar.gz").exists()
    manifest = json.loads((backup_dir / f"{stem}.manifest.json").read_text(encoding="utf-8"))
    assert manifest["assets"] is None
    assert mod.verify_backup_restore(created)["ok"] is True


def test_verify_restore_detects_manifest_tampering_and_missing_references(tmp_path: Path) -> None:
    mod = _load_backup_module()
    data_dir = tmp_path / "data"
    data_dir.mkdir()
    db_path = _seed_db_with_assets(data_dir)
    backup_dir = tmp_path / "backups"

    created, _ = mod.backup_sqlite_database(db_path, backup_dir, prefix="check")
    stem = created.name.removesuffix(".db")
    manifest_path = backup_dir / f"{stem}.manifest.json"

    # 1. Tamper manifest hash -> fails
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    manifest["db"]["sha256"] = "0" * 64
    manifest_path.write_text(json.dumps(manifest), encoding="utf-8")
    tampered = mod.verify_backup_restore(manifest_path)
    assert tampered["ok"] is False
    assert any("SHA-256 mismatch" in err for err in tampered["errors"])
    assert mod.main(["--verify-restore", str(manifest_path)]) == 1

    # 2. Missing referenced drawing on disk before backup -> verify-restore catches broken reference
    (data_dir / "drawings" / "usr_test123456" / "page1.webp").unlink()
    broken_dir = tmp_path / "backups_broken"
    broken_db, _ = mod.backup_sqlite_database(db_path, broken_dir, prefix="broken")
    broken_report = mod.verify_backup_restore(broken_db)
    assert broken_report["ok"] is False
    assert any("Missing storybook drawing" in err for err in broken_report["errors"])


def test_prune_old_backups_removes_companion_assets_and_manifests(tmp_path: Path) -> None:
    mod = _load_backup_module()
    db_path = tmp_path / "family_learning.db"
    conn = sqlite3.connect(db_path)
    initialize_database(conn)
    conn.commit()
    conn.close()

    backup_dir = tmp_path / "backups"
    backup_dir.mkdir()
    now = datetime(2026, 12, 25, 3, 30, tzinfo=ZoneInfo("Asia/Shanghai"))
    old_ts = (now - timedelta(days=20)).timestamp()
    for i in range(3):
        stem = f"daily-2026120{i}-033000"
        for ext in (".db", ".assets.tar.gz", ".manifest.json"):
            p = backup_dir / f"{stem}{ext}"
            p.write_bytes(b"old")
            os.utime(p, (old_ts - i * 10, old_ts - i * 10))

    created, pruned = mod.backup_sqlite_database(
        db_path, backup_dir, prefix="daily", retain_days=14, min_keep=2, now=now
    )
    assert created.is_file()
    assert len(pruned) == 2
    for removed_db in pruned:
        stem = removed_db.name.removesuffix(".db")
        assert not (backup_dir / f"{stem}.assets.tar.gz").exists()
        assert not (backup_dir / f"{stem}.manifest.json").exists()


def test_verify_restore_handles_corrupted_non_sqlite_db_gracefully(tmp_path: Path) -> None:
    mod = _load_backup_module()
    backup_dir = tmp_path / "corrupted"
    backup_dir.mkdir()
    fake_db = backup_dir / "daily-20261225-000000.db"
    fake_db.write_bytes(b"not a valid sqlite database file at all")
    manifest = {
        "version": 1,
        "prefix": "daily",
        "created_at": "2026-12-25T00:00:00+08:00",
        "db": {
            "filename": fake_db.name,
            "size_bytes": fake_db.stat().st_size,
            "sha256": mod._sha256_file(fake_db),
        },
        "assets": None,
    }
    manifest_path = backup_dir / "daily-20261225-000000.manifest.json"
    manifest_path.write_text(json.dumps(manifest), encoding="utf-8")

    report = mod.verify_backup_restore(manifest_path)
    assert report["ok"] is False
    assert report["errors"]
    assert mod.main(["--verify-restore", str(manifest_path)]) == 1


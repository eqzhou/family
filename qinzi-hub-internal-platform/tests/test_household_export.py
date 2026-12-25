"""Tests for tenant-isolated household ZIP export service and HTTP endpoint."""

from __future__ import annotations

import hashlib
import io
import json
import os
import re
import sqlite3
import zipfile
from pathlib import Path

from early_learning.api.app import create_app
from fastapi.testclient import TestClient
from qinzi_hub.gateway.mock_gateway import DeterministicMockAdapter
from qinzi_hub.repository.auth_repo import AuthRepository
from qinzi_hub.repository.household_export import build_household_export_zip
from qinzi_hub.repository.media_store import MediaStore
from qinzi_hub.repository.parent_settings import ParentSettingsRepository
from qinzi_hub.repository.sqlite_conn import open_sqlite_connection
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.safety.password import hash_password
from qinzi_hub.safety.session_auth import format_utc_iso, utc_now

CSRF_HEADERS = {
    "Origin": "http://testserver",
    "X-Requested-With": "fetch",
}

PNG_BYTES = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\xcf\xc0"
    b"\x00\x00\x03\x01\x01\x00\x18\xdd\x8d\xb0\x00\x00\x00\x00IEND\xaeB`\x82"
)


def _seed_two_users(tmp_path: Path) -> dict[str, object]:
    db_path = tmp_path / "family.db"
    media_dir = tmp_path / "media"
    drawings_dir = tmp_path / "drawings"
    media_dir.mkdir(parents=True, exist_ok=True)
    drawings_dir.mkdir(parents=True, exist_ok=True)

    repo = SQLiteLearnerRepository(db_path)
    auth_repo = AuthRepository(db_path)
    media_store = MediaStore(db_path, media_dir)
    parent_settings = ParentSettingsRepository(db_path, default_pin="1234")

    pw_hash_a = hash_password("AlphaPass123!")
    pw_hash_b = hash_password("BetaSecret456!")
    user_a = auth_repo.register_user(
        username="alice_home",
        display_name="Alice 妈妈",
        password_hash=pw_hash_a,
        invite_code="",
        allow_local_bootstrap=True,
    )
    invite = auth_repo.create_invite(created_by=user_a.id, code="INVITE-B", max_uses=5)
    user_b = auth_repo.register_user(
        username="bob_home",
        display_name="Bob 爸爸",
        password_hash=pw_hash_b,
        invite_code=invite.code,
    )
    now_iso = format_utc_iso(utc_now())
    token_hash_a = hashlib.sha256(b"raw-session-token-a").hexdigest()
    token_hash_b = hashlib.sha256(b"raw-session-token-b").hexdigest()
    auth_repo.create_session(
        user_id=user_a.id,
        token_hash=token_hash_a,
        expires_at="2099-01-01T00:00:00Z",
    )
    auth_repo.create_session(
        user_id=user_b.id,
        token_hash=token_hash_b,
        expires_at="2099-01-01T00:00:00Z",
    )

    parent_settings.update_pin(user_a.id, new_pin="2468", current_pin="1234")
    parent_settings.set_console_lock(user_a.id, enabled=True, pin="2468")

    child_a = repo.create_child(
        user_id=user_a.id,
        display_name="小星",
        age_years=5.5,
        mode="explorer",
        avatar_emoji="🌟",
        interests=["dinosaurs"],
    )
    child_b = repo.create_child(
        user_id=user_b.id,
        display_name="小月",
        age_years=4.0,
        mode="director",
        avatar_emoji="🌙",
        interests=["trains"],
    )

    with open_sqlite_connection(db_path) as conn:
        conn.execute(
            "INSERT INTO storybooks (user_id, id, child_id, created_at, payload_json) VALUES (?, ?, ?, ?, ?)",
            (user_a.id, "book_a1", child_a.id, now_iso, json.dumps({"title": "小星恐龙绘本"}, ensure_ascii=False)),
        )
        conn.execute(
            "INSERT INTO storybooks (user_id, id, child_id, created_at, payload_json) VALUES (?, ?, ?, ?, ?)",
            (user_b.id, "book_b1", child_b.id, now_iso, json.dumps({"title": "小月火车绘本"}, ensure_ascii=False)),
        )
        conn.execute(
            "INSERT OR REPLACE INTO user_settings (user_id, key, value, updated_at) VALUES (?, ?, ?, ?)",
            (user_a.id, "preferred_theme", "warm-paper", now_iso),
        )
        conn.execute(
            "INSERT OR REPLACE INTO user_settings (user_id, key, value, updated_at) VALUES (?, ?, ?, ?)",
            (user_a.id, "api_secret_token", "SUPER_SECRET_DO_NOT_EXPORT", now_iso),
        )

    media_a = media_store.save_media(
        user_id=user_a.id,
        child_id=child_a.id,
        kind="photo",
        mime_type="image/png",
        content=PNG_BYTES,
        caption_zh="小星照片",
    )
    media_b = media_store.save_media(
        user_id=user_b.id,
        child_id=child_b.id,
        kind="photo",
        mime_type="image/png",
        content=PNG_BYTES + b"B",
        caption_zh="小月照片",
    )

    draw_a_dir = drawings_dir / user_a.id
    draw_b_dir = drawings_dir / user_b.id
    draw_a_dir.mkdir(parents=True, exist_ok=True)
    draw_b_dir.mkdir(parents=True, exist_ok=True)
    (draw_a_dir / "dino.png").write_bytes(PNG_BYTES)
    (draw_a_dir / "pending.png.tmp").write_bytes(b"temporary-ignored")
    (draw_b_dir / "train.png").write_bytes(PNG_BYTES + b"TRAIN")

    return {
        "db_path": db_path,
        "media_dir": media_dir,
        "drawings_dir": drawings_dir,
        "user_a": user_a,
        "user_b": user_b,
        "pw_hash_a": pw_hash_a,
        "pw_hash_b": pw_hash_b,
        "token_hash_a": token_hash_a,
        "token_hash_b": token_hash_b,
        "child_a": child_a,
        "child_b": child_b,
        "media_a": media_a,
        "media_b": media_b,
    }


def test_household_export_isolation_redaction_and_manifest_integrity(tmp_path: Path) -> None:
    env = _seed_two_users(tmp_path)
    user_a = env["user_a"]
    dest_zip = tmp_path / "out" / "alice.zip"

    manifest = build_household_export_zip(
        env["db_path"],
        env["media_dir"],
        env["drawings_dir"],
        user_a.id,
        dest_zip=dest_zip,
    )

    assert dest_zip.is_file()
    with zipfile.ZipFile(dest_zip, "r") as zf:
        names = set(zf.namelist())
        assert "manifest.json" in names
        assert "data/user_profile.json" in names
        assert "data/children.json" in names
        assert "data/storybooks.json" in names
        assert f"media/{env['media_a'].rel_path}" in names
        assert f"drawings/{user_a.id}/dino.png" in names

        # Excluded sensitive/system tables and .tmp files
        assert "data/users.json" not in names
        assert "data/auth_sessions.json" not in names
        assert "data/invite_codes.json" not in names
        assert "data/schema_migrations.json" not in names
        assert f"drawings/{user_a.id}/pending.png.tmp" not in names

        # Strict tenant isolation: zero files or records from User B
        assert f"media/{env['media_b'].rel_path}" not in names
        assert f"drawings/{env['user_b'].id}/train.png" not in names

        children = json.loads(zf.read("data/children.json").decode("utf-8"))
        assert [c["display_name"] for c in children] == ["小星"]

        storybooks = json.loads(zf.read("data/storybooks.json").decode("utf-8"))
        assert [b["id"] for b in storybooks] == ["book_a1"]

        settings = json.loads(zf.read("data/user_settings.json").decode("utf-8"))
        setting_keys = [row["key"] for row in settings]
        assert "preferred_theme" in setting_keys
        assert "parent_pin" not in setting_keys
        assert "parent_pin_hash" not in setting_keys
        assert "api_secret_token" not in setting_keys

        # Redaction sweep across every single file inside the archive
        forbidden_substrings = (
            str(env["pw_hash_a"]),
            str(env["pw_hash_b"]),
            str(env["token_hash_a"]),
            str(env["token_hash_b"]),
            "parent_pin_hash",
            "SUPER_SECRET_DO_NOT_EXPORT",
            "bob_home",
            "小月",
            "小月火车绘本",
        )
        for member in zf.namelist():
            if member == "manifest.json":
                continue
            raw_text = zf.read(member).decode("utf-8", errors="ignore")
            for forbidden in forbidden_substrings:
                assert forbidden not in raw_text, f"Found {forbidden!r} in {member}"

        # Manifest byte_size and SHA-256 verification
        parsed_manifest = json.loads(zf.read("manifest.json").decode("utf-8"))
        assert parsed_manifest == manifest
        manifest_entries = parsed_manifest["files"]
        assert parsed_manifest["file_count"] == len(manifest_entries)
        assert len(manifest_entries) == len(names) - 1
        for entry in manifest_entries:
            payload = zf.read(entry["path"])
            assert len(payload) == entry["byte_size"]
            assert hashlib.sha256(payload).hexdigest() == entry["sha256"]


def test_household_export_rejects_path_traversal_and_symlinks(tmp_path: Path) -> None:
    env = _seed_two_users(tmp_path)
    user_a = env["user_a"]
    outside_secret = tmp_path / "outside_secret.txt"
    outside_secret.write_text("TOP_SECRET_OUTSIDE_DATA", encoding="utf-8")

    foreign_path = env["media_b"].rel_path
    with sqlite3.connect(env["db_path"]) as conn:
        conn.execute("UPDATE family_media SET rel_path = ? WHERE id = ?", (foreign_path, env["media_a"].id))

    # Inject a traversal row and a symlinked media file into family_media
    symlink_media = env["media_dir"] / user_a.id / "evil_link.png"
    symlink_media.parent.mkdir(parents=True, exist_ok=True)
    os.symlink(outside_secret, symlink_media)

    with sqlite3.connect(env["db_path"]) as conn:
        conn.execute(
            """INSERT INTO family_media
               (id, user_id, child_id, kind, mime_type, byte_size, rel_path, caption_zh, created_at)
               VALUES (?, ?, ?, 'photo', 'image/png', 10, ?, '', '2026-12-25T00:00:00Z')""",
            ("med_0000000000000001", user_a.id, env["child_a"].id, "../outside_secret.txt"),
        )
        conn.execute(
            """INSERT INTO family_media
               (id, user_id, child_id, kind, mime_type, byte_size, rel_path, caption_zh, created_at)
               VALUES (?, ?, ?, 'photo', 'image/png', 10, ?, '', '2026-12-25T00:00:00Z')""",
            ("med_0000000000000002", user_a.id, env["child_a"].id, f"{user_a.id}/evil_link.png"),
        )
        conn.commit()

    # Add an escaping symlink inside drawings/<user_a>/
    symlink_drawing = env["drawings_dir"] / user_a.id / "escape.png"
    os.symlink(outside_secret, symlink_drawing)

    dest_zip = tmp_path / "safe.zip"
    build_household_export_zip(
        env["db_path"],
        env["media_dir"],
        env["drawings_dir"],
        user_a.id,
        dest_zip=dest_zip,
    )

    with zipfile.ZipFile(dest_zip, "r") as zf:
        names = set(zf.namelist())
        assert f"media/{foreign_path}" not in names
        assert foreign_path.encode() not in zf.read("data/family_media.json")
        assert not any("outside_secret" in name for name in names)
        assert not any("evil_link" in name for name in names)
        assert not any("escape.png" in name for name in names)
        for member in names:
            assert b"TOP_SECRET_OUTSIDE_DATA" not in zf.read(member)


def test_parent_export_endpoint_auth_csrf_pin_and_headers(tmp_path: Path) -> None:
    db_path = tmp_path / "api_export.db"
    app = create_app(db_path=db_path, gateway=DeterministicMockAdapter())

    with TestClient(app) as client:
        # 1. Unauthenticated -> 401
        res_unauth = client.post("/api/parent/export", headers=CSRF_HEADERS)
        assert res_unauth.status_code == 401

        # Register user A (local bootstrap)
        reg = client.post(
            "/api/auth/register",
            json={"username": "parent_a", "password": "Password123!", "display_name": "家长A"},
            headers=CSRF_HEADERS,
        )
        assert reg.status_code == 201

        # 2. Missing CSRF header -> 403
        res_no_csrf = client.post("/api/parent/export")
        assert res_no_csrf.status_code == 403

        # 3. Enable parent console lock
        pin_up = client.put(
            "/api/parent/pin",
            json={"new_pin": "5678", "current_pin": "1234"},
            headers=CSRF_HEADERS,
        )
        assert pin_up.status_code == 200
        lock_on = client.patch(
            "/api/parent/pin/lock",
            json={"enabled": True, "pin": "5678"},
            headers=CSRF_HEADERS,
        )
        assert lock_on.status_code == 200

        # 4. Locked without PIN -> 403
        res_no_pin = client.post("/api/parent/export", headers=CSRF_HEADERS)
        assert res_no_pin.status_code == 403

        # 5. Locked with wrong PIN -> 403
        res_bad_pin = client.post(
            "/api/parent/export",
            headers={**CSRF_HEADERS, "X-Parent-Pin": "0000"},
        )
        assert res_bad_pin.status_code == 403

        # 6. Locked with correct PIN -> 200 ZIP + strict headers
        res_ok = client.post(
            "/api/parent/export",
            headers={**CSRF_HEADERS, "X-Parent-Pin": "5678"},
        )
        assert res_ok.status_code == 200
        assert res_ok.headers["content-type"].startswith("application/zip")
        assert re.search(
            r'attachment;\s*filename="family-archive-\d{8}\.zip"',
            res_ok.headers["content-disposition"],
        )
        assert res_ok.headers["cache-control"] == "private, no-store"
        assert res_ok.headers["x-content-type-options"] == "nosniff"

        with zipfile.ZipFile(io.BytesIO(res_ok.content), "r") as zf:
            profile = json.loads(zf.read("data/user_profile.json").decode("utf-8"))
            assert profile["username"] == "parent_a"
            assert "password_hash" not in profile
            manifest = json.loads(zf.read("manifest.json").decode("utf-8"))
            assert manifest["format_version"] == "1.0"
            assert manifest["file_count"] == len(zf.namelist()) - 1

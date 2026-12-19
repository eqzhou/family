"""Comprehensive integration & boundary tests for Slice W3B."""

from __future__ import annotations

import sqlite3
from pathlib import Path

from early_learning.api.app import create_app
from early_learning.curriculum.interests import resolve_interest_icons, resolve_worksheet_theme
from early_learning.math_engine.generator import build_problem
from qinzi_hub.domain.models import LearningAttempt
from qinzi_hub.repository.auth_repo import AuthRepository
from qinzi_hub.repository.schema import initialize_database
from qinzi_hub.repository.schema_extensions import apply_schema_extensions
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from tiny_steps.album_helpers import format_age_at_date
from w3b_support import _TINY_PNG, _login_client, _upload_media


def test_schema_extensions_idempotent_on_legacy_tables(tmp_path: Path) -> None:
    db_path = tmp_path / "legacy_w3b.db"
    conn = sqlite3.connect(str(db_path))
    conn.executescript(
        """
        CREATE TABLE children (
            user_id TEXT NOT NULL DEFAULT 'legacy_owner',
            created_at TEXT NOT NULL DEFAULT '',
            id TEXT PRIMARY KEY,
            display_name TEXT NOT NULL,
            age_years REAL NOT NULL,
            mode TEXT NOT NULL,
            avatar_emoji TEXT NOT NULL,
            interests_json TEXT NOT NULL,
            math_stage TEXT NOT NULL,
            english_stage TEXT NOT NULL,
            daily_limit_seconds INTEGER NOT NULL
        );
        CREATE TABLE growth_milestones (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            child_id TEXT NOT NULL,
            category TEXT NOT NULL,
            title_zh TEXT NOT NULL,
            note_zh TEXT NOT NULL DEFAULT '',
            happened_date TEXT NOT NULL,
            icon_key TEXT NOT NULL DEFAULT 'star',
            height_cm REAL,
            weight_kg REAL,
            created_at TEXT NOT NULL
        );
        CREATE TABLE family_habits (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            child_id TEXT NOT NULL,
            title_zh TEXT NOT NULL,
            subtitle_zh TEXT NOT NULL DEFAULT '',
            icon_key TEXT NOT NULL DEFAULT 'star',
            reward_stars INTEGER NOT NULL DEFAULT 1,
            is_active INTEGER NOT NULL DEFAULT 1,
            sort_order INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        );
        CREATE TABLE family_habit_checkins (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            child_id TEXT NOT NULL,
            habit_id TEXT NOT NULL,
            checkin_date TEXT NOT NULL,
            note_zh TEXT NOT NULL DEFAULT '',
            stars_awarded INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL
        );
        INSERT INTO children VALUES ('legacy_owner', '', 'ch_old', '乐乐', 5, 'explorer', '🦊', '[]', 'M1', 'E1', 0);
        """
    )
    initialize_database(conn)
    apply_schema_extensions(conn)
    child_cols = {r[1] for r in conn.execute("PRAGMA table_info(children)").fetchall()}
    assert {"birth_date", "gender", "hidden_studios_json", "bedtime_hour"}.issubset(child_cols)
    mls_cols = {r[1] for r in conn.execute("PRAGMA table_info(growth_milestones)").fetchall()}
    assert {"media_urls_json", "audio_url", "location_zh"}.issubset(mls_cols)
    hab_cols = {r[1] for r in conn.execute("PRAGMA table_info(family_habits)").fetchall()}
    assert {"category", "time_of_day", "schedule_rule"}.issubset(hab_cols)
    chk_cols = {r[1] for r in conn.execute("PRAGMA table_info(family_habit_checkins)").fetchall()}
    assert {"companion_role", "photo_url", "mood_tag"}.issubset(chk_cols)
    row = conn.execute("SELECT display_name, bedtime_hour FROM children WHERE id = 'ch_old'").fetchone()
    assert row == ("乐乐", 21)
    conn.close()


def test_format_age_at_date_handles_month_borrow_and_invalid_inputs() -> None:
    assert format_age_at_date("2022-07-20", "2026-12-20") == "4 岁 5 个月"
    assert format_age_at_date("2022-07-20", "2026-12-19") == "4 岁 4 个月"
    assert format_age_at_date("2026-12-01", "2026-12-15") == "出生当月"
    assert format_age_at_date("2027-01-01", "2026-12-15") == ""
    assert format_age_at_date("", "2026-12-15") == ""


def test_tiny_steps_media_ownership_patch_body_trend_and_filters(tmp_path: Path) -> None:
    db_path = tmp_path / "w3b_growth.db"
    app = create_app(db_path=db_path)
    auth_repo = AuthRepository(db_path)
    repo = SQLiteLearnerRepository(db_path)

    client_a, user_a = _login_client(app, auth_repo, "w3b_parent_a")
    client_b, user_b = _login_client(app, auth_repo, "w3b_parent_b")

    child_a1 = repo.create_child(
        user_a, display_name="姐姐", age_years=5.0, mode="explorer", birth_date="2021-07-15"
    )
    child_a2 = repo.create_child(user_a, display_name="弟弟", age_years=3.0, mode="director")
    child_b = repo.create_child(user_b, display_name="邻家娃", age_years=4.0, mode="explorer")

    photo_a1 = _upload_media(client_a, child_a1.id, "photo", "image/png", _TINY_PNG)
    audio_a1 = _upload_media(client_a, child_a1.id, "audio", "audio/wav", b"RIFF1234WAVEfmt ")
    photo_a2 = _upload_media(client_a, child_a2.id, "photo", "image/png", _TINY_PNG)
    photo_b = _upload_media(client_b, child_b.id, "photo", "image/png", _TINY_PNG)

    # Reject cross-user, cross-child, wrong-kind, and external media URLs
    for bad_payload in (
        {"media_urls": [photo_b["url"]]},
        {"media_urls": [photo_a2["url"]]},
        {"media_urls": [audio_a1["url"]]},
        {"audio_url": photo_a1["url"]},
        {"media_urls": ["https://evil.example/x.png"]},
    ):
        res = client_a.post(
            f"/api/growth-album/{child_a1.id}/milestones",
            json={"category": "outing", "title_zh": "公园野餐", **bad_payload},
        )
        assert res.status_code == 422, (bad_payload, res.text)

    # Create two body-growth milestones + check personal trend delta & NO fabricated medical bands
    m1 = client_a.post(
        f"/api/growth-album/{child_a1.id}/milestones",
        json={
            "category": "body_growth",
            "title_zh": "秋季测量",
            "happened_date": "2026-09-15",
            "height_cm": 110.0,
            "weight_kg": 18.0,
            "location_zh": "社区医院",
            "media_urls": [photo_a1["url"]],
            "audio_url": audio_a1["url"],
        },
    )
    assert m1.status_code == 201, m1.text
    m1_id = m1.json()["milestone"]["id"]

    m2 = client_a.post(
        f"/api/growth-album/{child_a1.id}/milestones",
        json={
            "category": "body_growth",
            "title_zh": "冬季测量",
            "happened_date": "2026-12-15",
            "height_cm": 112.4,
            "weight_kg": 18.7,
            "location_zh": "家中客厅",
        },
    )
    assert m2.status_code == 201, m2.text

    # Patch m1 to remove audio_url & update location; old audio media should be deleted
    patch_res = client_a.patch(
        f"/api/growth-album/{child_a1.id}/milestones/{m1_id}",
        json={"location_zh": "森林公园", "audio_url": "", "note_zh": "笑得很开心"},
    )
    assert patch_res.status_code == 200, patch_res.text
    assert patch_res.json()["milestone"]["location_zh"] == "森林公园"
    assert client_a.get(str(audio_a1["url"])).status_code == 404
    assert client_b.patch(
        f"/api/growth-album/{child_a1.id}/milestones/{m1_id}", json={"title_zh": "篡改"}
    ).status_code == 404

    album_res = client_a.get(f"/api/growth-album/{child_a1.id}?limit=1")
    assert album_res.status_code == 200
    album = album_res.json()
    assert album["has_more"] is True
    assert album["body_growth"]["has_reference_bands"] is False
    assert "未内置本地权威儿保医学参考带" in album["body_growth"]["reference_band_note_zh"]
    hist = album["body_growth"]["history"]
    assert len(hist) == 2
    assert hist[0]["age_label_zh"] == "5 岁 2 个月"
    assert hist[1]["height_delta_cm"] == 2.4
    assert hist[1]["weight_delta_kg"] == 0.7

    search_res = client_a.get(f"/api/growth-album/{child_a1.id}?q=森林公园&month=2026-09")
    assert search_res.status_code == 200
    assert len(search_res.json()["entries"]) == 1
    assert client_a.get(f"/api/growth-album/{child_a1.id}?month=2026-13").status_code == 422


def test_parent_action_console_prioritize_weak_printable_and_interests(tmp_path: Path) -> None:
    db_path = tmp_path / "w3b_parent.db"
    app = create_app(db_path=db_path)
    auth_repo = AuthRepository(db_path)
    repo = SQLiteLearnerRepository(db_path)
    client, user_id = _login_client(app, auth_repo, "action_parent")

    child = repo.create_child(
        user_id,
        display_name="朵朵",
        age_years=5.5,
        mode="explorer",
        interests=["恐龙"],
        math_stage="M1",
        english_stage="E1",
    )

    # Profile update for new fields + validation guard
    upd = client.put(
        f"/api/parent/profile/{child.id}",
        json={
            "birth_date": "2021-06-01",
            "gender": "girl",
            "bedtime_hour": 20,
            "hidden_studios": ["toddler_play"],
        },
    )
    assert upd.status_code == 200, upd.text
    assert upd.json()["birth_date"] == "2021-06-01"
    assert upd.json()["hidden_studios"] == ["toddler_play"]
    assert upd.json()["bedtime_hour"] == 20
    assert client.put(f"/api/parent/profile/{child.id}", json={"birth_date": "2099-01-01"}).status_code == 422
    assert client.put(f"/api/parent/profile/{child.id}", json={"hidden_studios": ["bad_id"]}).status_code == 422

    # Interests wire into icons & printable header theme
    assert resolve_interest_icons(["恐龙"]) == ["dino"]
    assert resolve_worksheet_theme(["恐龙"]) == ("dino", "小恐龙")
    dino_hits = sum(
        1
        for seed in range(25)
        if build_problem("count_1_5", seed=seed, preferred_icons=["dino"]).visual_spec.icon_key == "dino"
    )
    assert dino_hits >= 10

    # Record a wrong attempt + prioritize review item
    repo.record_attempt(
        user_id,
        LearningAttempt(child_id=child.id, domain="math", skill_id="bonds_10", correct=False),
    )
    pin_res = client.post(
        f"/api/children/{child.id}/review-queue/prioritize",
        json={"domain": "english", "skill_id": "cat"},
    )
    assert pin_res.status_code == 200
    assert any(item["skill_id"] == "cat" for item in pin_res.json()["review_queue"]["english_due"])
    assert (
        client.post(
            f"/api/children/{child.id}/review-queue/prioritize",
            json={"domain": "math", "skill_id": "not_a_real_skill"},
        ).status_code
        == 422
    )

    # Action overview returns stage progress + 104-word vocab matrix + weak skills
    ov = client.get(f"/api/parent/children/{child.id}/action-overview")
    assert ov.status_code == 200
    body = ov.json()
    assert len(body["vocab_matrix"]) >= 100
    assert body["math_progress"]["goal_zh"]
    assert any(w["skill_id"] == "bonds_10" for w in body["weak_math_skills"])

    # Weak-only printable worksheet prioritizes weak math & prioritized word + theme icon
    sheet = client.get(f"/api/printable/{child.id}?weak_only=true&subject=both")
    assert sheet.status_code == 200
    s_body = sheet.json()
    assert s_body["weak_only"] is True
    assert s_body["theme_icon_key"] == "dino"
    assert s_body["theme_label_zh"] == "小恐龙"
    assert (
        client.get(f"/api/printable/{child.id}?weak_only=true&subject=both").json()["math_items"][0][
            "skill_id"
        ]
        == "bonds_10"
    )
    assert s_body["english_items"][0]["id"] == "cat"

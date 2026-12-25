"""Standalone tests for Story Nest (故事窝) verifying direct qinzi-hub reuse & tenant isolation."""

from __future__ import annotations

from datetime import timedelta
from pathlib import Path

from fastapi.testclient import TestClient
from qinzi_hub.gateway.mock_gateway import DeterministicMockAdapter
from qinzi_hub.repository.auth_repo import AuthRepository
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.safety.password import hash_password
from qinzi_hub.safety.session_auth import (
    SESSION_COOKIE_NAME,
    format_utc_iso,
    generate_session_token,
    hash_session_token,
    utc_now,
)
from story_nest.api.app import create_app


def _seed_user_client(db_path: Path, app, username: str) -> tuple[TestClient, str, str]:
    auth_repo = AuthRepository(db_path)
    learner_repo = SQLiteLearnerRepository(db_path)
    user = auth_repo.register_user(
        username=username,
        display_name=username.title(),
        password_hash=hash_password("bedtime-pass-123"),
        invite_code="",
        env_invite_code="",
        allow_local_bootstrap=True,
    ) if auth_repo.count_users() == 0 else auth_repo.register_user(
        username=username,
        display_name=username.title(),
        password_hash=hash_password("bedtime-pass-123"),
        invite_code="TEST-INV",
        env_invite_code="TEST-INV",
        allow_local_bootstrap=False,
    )
    raw_token = generate_session_token()
    auth_repo.create_session(
        user_id=user.id,
        token_hash=hash_session_token(raw_token),
        expires_at=format_utc_iso(utc_now() + timedelta(days=30)),
        user_agent="pytest",
        ip_address="127.0.0.1",
    )
    child = learner_repo.create_child(
        user.id,
        display_name=f"{username}宝",
        age_years=5.0,
        mode="explorer",
        avatar_emoji="🌙",
        interests=["小兔子"],
    )
    client = TestClient(
        app,
        headers={"X-Requested-With": "fetch", "Origin": "http://testserver"},
    )
    client.cookies.set(SESSION_COOKIE_NAME, raw_token)
    return client, user.id, child.id


def test_standalone_story_nest_series_continuity_tts_and_isolation(tmp_path: Path) -> None:
    db_path = tmp_path / "story_nest.db"
    app = create_app(db_path=db_path, gateway=DeterministicMockAdapter())
    anon = TestClient(app, headers={"X-Requested-With": "fetch", "Origin": "http://testserver"})

    assert anon.get("/api/health").json() == {"ok": True, "product": "story-nest-bedtime-tales"}
    assert anon.get("/api/bedtime/series").status_code == 401

    alice, _, alice_child = _seed_user_client(db_path, app, "alice")
    bob, _, bob_child = _seed_user_client(db_path, app, "bob")

    # Series catalog returns 5 curated bedtime series
    series_res = alice.get("/api/bedtime/series")
    assert series_res.status_code == 200
    assert len(series_res.json()["series"]) == 5

    # Invalid series rejected with 422
    assert (
        alice.post(f"/api/bedtime/{alice_child}/tales", json={"series_id": "unknown"}).status_code
        == 422
    )

    # Create Night 1 and Night 2 episodes with series continuity
    ep1 = alice.post(
        f"/api/bedtime/{alice_child}/tales",
        json={"series_id": "moon_bunny", "child_day_memory": "今天在公园滑了滑梯", "mood": "cozy"},
    )
    assert ep1.status_code == 201
    book1 = ep1.json()["book"]
    assert len(book1["pages"]) == 5
    assert "滑了滑梯" in book1["pages"][1]["chinese_caption"]

    ep2 = alice.post(
        f"/api/bedtime/{alice_child}/tales",
        json={"series_id": "moon_bunny", "mood": "dreamy"},
    )
    assert ep2.status_code == 201
    book2 = ep2.json()["book"]
    assert "第 2 晚" in book2["title_zh"]

    # Playlist surfaces both episodes newest-first
    playlist = alice.get(f"/api/bedtime/{alice_child}/playlist").json()
    assert len(playlist["items"]) == 2
    assert playlist["items"][0]["book"]["id"] == book2["id"]
    assert playlist["items"][0]["series_badge_zh"] == "晚安连载 · 月光小兔软绵绵"

    # Cross-tenant isolation strictly returns 404
    assert bob.get(f"/api/bedtime/{alice_child}/playlist").status_code == 404
    assert (
        bob.post(f"/api/bedtime/{alice_child}/tales", json={"series_id": "moon_bunny"}).status_code
        == 404
    )
    assert bob.get(f"/api/bedtime/{bob_child}/playlist").json()["items"] == []

    # Standalone bedtime TTS endpoint enforces CSRF and returns 204 for mock silent gateway
    raw_no_csrf = TestClient(app)
    alice_cookie = next(
        (c.value for c in alice.cookies.jar if c.name == SESSION_COOKIE_NAME), ""
    )
    raw_no_csrf.cookies.set(SESSION_COOKIE_NAME, alice_cookie)
    assert raw_no_csrf.post("/api/bedtime/tts", json={"text": "Goodnight moon"}).status_code == 403
    assert alice.post("/api/bedtime/tts", json={"text": "Goodnight moon"}).status_code == 204

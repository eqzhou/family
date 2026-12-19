"""Integration, concurrency, media ownership, dedupe & atomic rollback tests for outing recap."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from pathlib import Path

import pytest
from early_learning.api.app import create_app as create_hub_app
from fastapi.testclient import TestClient
from qinzi_hub.gateway.mock_gateway import DeterministicMockAdapter
from qinzi_hub.repository.auth_repo import AuthRepository
from qinzi_hub.repository.media_store import MediaStore
from qinzi_hub.repository.sqlite_conn import open_sqlite_connection
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.safety.password import hash_password
from qinzi_hub.safety.session_auth import (
    CSRF_HEADER_NAME,
    SESSION_COOKIE_NAME,
    format_utc_iso,
    generate_session_token,
    hash_session_token,
    utc_now,
)
from weekend_outing.domain import CompleteOutingPlanReq, CreateOutingPlaceReq, CreateOutingPlanReq
from weekend_outing.store import WeekendOutingStore


def _login_client(app, auth_repo: AuthRepository, username: str) -> tuple[TestClient, str]:
    is_first = auth_repo.count_users() == 0
    user = auth_repo.register_user(
        username=username,
        display_name=username,
        password_hash=hash_password("TestPass123!"),
        invite_code="" if is_first else "TEST-INV",
        env_invite_code="" if is_first else "TEST-INV",
        allow_local_bootstrap=is_first,
    )
    raw_token = generate_session_token()
    auth_repo.create_session(
        user_id=user.id,
        token_hash=hash_session_token(raw_token),
        expires_at=format_utc_iso(utc_now() + timedelta(days=7)),
    )
    client = TestClient(app, base_url="http://testserver")
    client.cookies.set(SESSION_COOKIE_NAME, raw_token)
    client.headers.update({"Origin": "http://testserver", CSRF_HEADER_NAME: "1"})
    return client, user.id


def test_outing_full_hub_integration_dedupe_media_and_repeat_idempotency(tmp_path: Path) -> None:
    db_path = tmp_path / "hub.db"
    app = create_hub_app(db_path=db_path, gateway=DeterministicMockAdapter())
    auth_repo = AuthRepository(db_path)
    repo = SQLiteLearnerRepository(db_path)

    client_a, uid_a = _login_client(app, auth_repo, "family_a")
    client_b, uid_b = _login_client(app, auth_repo, "family_b")

    sister = repo.create_child(uid_a, display_name="姐姐", age_years=6.0, mode="explorer")
    brother = repo.create_child(uid_a, display_name="弟弟", age_years=3.5, mode="director")
    other_child = repo.create_child(uid_b, display_name="邻家宝", age_years=5.0, mode="explorer")

    # Upload owned photo under sister + foreign photo under family_b + audio under sister
    photo_a = client_a.post(
        "/api/media/upload",
        data={"child_id": sister.id, "kind": "photo", "caption_zh": "合影"},
        files={"file": ("outing.png", b"\x89PNG\r\n\x1a\nmockpng", "image/png")},
    )
    assert photo_a.status_code == 201
    photo_a_url = photo_a.json()["url"]
    photo_a_id = photo_a.json()["id"]

    audio_a = client_a.post(
        "/api/media/upload",
        data={"child_id": sister.id, "kind": "audio", "caption_zh": "录音"},
        files={"file": ("voice.wav", b"RIFFmockWAVE", "audio/wav")},
    )
    assert audio_a.status_code == 201

    photo_b = client_b.post(
        "/api/media/upload",
        data={"child_id": other_child.id, "kind": "photo", "caption_zh": "别家照片"},
        files={"file": ("other.png", b"\x89PNG\r\n\x1a\nother", "image/png")},
    )
    assert photo_b.status_code == 201

    place = client_a.post(
        "/api/weekend-outing/places",
        json={"name_zh": "湿地森林公园", "setting_type": "outdoor", "drive_minutes": 25},
    ).json()
    plan = client_a.post(
        "/api/weekend-outing/plans/generate",
        json={
            "title_zh": "湿地找蜗牛",
            "place_id": place["id"],
            "category": "park",
            "participant_child_ids": [sister.id, sister.id, brother.id],
            "planned_date": "2099-05-01",
        },
    )
    assert plan.status_code == 201
    plan_id = plan.json()["id"]
    assert plan.json()["participant_child_ids"] == [sister.id, brother.id]

    # Reject foreign photo, external URL, audio media, foreign child
    assert client_a.post(
        f"/api/weekend-outing/plans/{plan_id}/complete",
        json={"review_rating": 5, "photo_urls": [photo_b.json()["url"]]},
    ).status_code == 422
    assert client_a.post(
        f"/api/weekend-outing/plans/{plan_id}/complete",
        json={"review_rating": 5, "photo_urls": ["https://evil.example/a.jpg"]},
    ).status_code == 422
    assert client_a.post(
        f"/api/weekend-outing/plans/{plan_id}/complete",
        json={"review_rating": 5, "photo_urls": [audio_a.json()["url"]]},
    ).status_code == 422
    assert client_a.post(
        f"/api/weekend-outing/plans/{plan_id}/complete",
        json={"review_rating": 5, "participant_child_ids": [other_child.id]},
    ).status_code == 404

    # Complete with duplicated child IDs -> deduplicated +2 stars, milestone, check-in
    comp = client_a.post(
        f"/api/weekend-outing/plans/{plan_id}/complete",
        json={
            "review_rating": 5,
            "review_quote_zh": "蜗牛背着自己的小房子去旅行！",
            "review_notes_zh": "停车方便，树荫很多",
            "photo_urls": [photo_a_url, photo_a_url],
            "participant_child_ids": [sister.id, sister.id, brother.id, brother.id],
        },
    )
    assert comp.status_code == 200
    body = comp.json()
    assert body["already_completed"] is False
    assert body["stars_awarded_by_child"] == {sister.id: 2, brother.id: 2}
    assert len(body["milestones_created"]) == 2
    assert len(body["habit_checkins_created"]) == 2
    assert "湿地森林公园" in body["bedtime_memory_seed_zh"]
    assert len(body["bedtime_memory_seed_zh"]) <= 120

    # Place visited_count incremented once
    places_after = client_a.get("/api/weekend-outing/places").json()
    assert places_after[0]["visited_count"] == 1

    # Both children see outing milestone (clamped to <= today), outdoor check-in & all 4 default habits, +2 stars
    for ch in (sister, brother):
        album = client_a.get(f"/api/growth-album/{ch.id}").json()
        outing_items = [e for e in album["entries"] if e["kind"] == "milestone" and e["title_zh"] == "周末出游：湿地找蜗牛"]
        assert len(outing_items) == 1
        assert outing_items[0]["media_urls"] == [photo_a_url]
        assert outing_items[0]["occurred_date"] < "2099-01-01"

        moments = client_a.get(f"/api/family-moments/{ch.id}").json()
        assert moments["total_habits"] == 4
        assert moments["today_checked_count"] == 1

        stars = client_a.get(f"/api/children/{ch.id}/stars").json()
        assert stars["summary"]["available_stars"] == 2
        assert any(ev["source"] == "weekend_outing" and ev["delta"] == 2 for ev in stars["events"])

    # Repeat complete is idempotent: no duplicate stars/milestones/visited_count
    comp2 = client_a.post(
        f"/api/weekend-outing/plans/{plan_id}/complete",
        json={"review_rating": 4, "photo_urls": []},
    )
    assert comp2.status_code == 200
    assert comp2.json()["already_completed"] is True
    assert comp2.json()["stars_awarded_by_child"] == {}
    assert client_a.get("/api/weekend-outing/places").json()[0]["visited_count"] == 1
    assert client_a.get(f"/api/children/{sister.id}/stars").json()["summary"]["available_stars"] == 2

    # Deleting sister's synced mls-out milestone does NOT delete shared outing photo
    sister_mls_id = f"mls-out-{plan_id}-{sister.id}"
    assert client_a.delete(f"/api/growth-album/{sister.id}/milestones/{sister_mls_id}").status_code == 200
    assert client_a.get(f"/api/media/{photo_a_id}").status_code == 200

    # Deleting plan keeps photo if brother's milestone still references it
    assert client_a.delete(f"/api/weekend-outing/plans/{plan_id}").status_code == 200
    assert client_a.get(f"/api/media/{photo_a_id}").status_code == 200

    # Cross-tenant cannot read family_a's media
    assert client_b.get(f"/api/media/{photo_a_id}").status_code == 404


def test_outing_concurrent_complete_and_atomic_rollback(tmp_path: Path, monkeypatch) -> None:
    db_path = tmp_path / "race.db"
    outing_store = WeekendOutingStore(db_path)
    auth_repo = AuthRepository(db_path)
    repo = SQLiteLearnerRepository(db_path)
    stars_store = StarsRepository(db_path)
    _media = MediaStore(db_path, tmp_path / "media")

    user = auth_repo.register_user(
        username="race_fam", display_name="race", password_hash=hash_password("TestPass123!"),
        invite_code="", env_invite_code="", allow_local_bootstrap=True,
    )
    c1 = repo.create_child(user.id, display_name="大宝", age_years=6.0, mode="explorer")
    c2 = repo.create_child(user.id, display_name="二宝", age_years=4.0, mode="director")
    place = outing_store.create_place(user.id, CreateOutingPlaceReq(name_zh="植物园"))
    plan = outing_store.create_plan(
        user.id,
        CreateOutingPlanReq(title_zh="植物园寻宝", place_id=place.id, participant_child_ids=[c1.id, c2.id]),
    )

    # Atomic rollback when star award fails on 2nd child
    orig_award = stars_store.award_stars_in_conn
    calls = 0

    def fail_on_second(*args, **kwargs):
        nonlocal calls
        calls += 1
        if calls == 2:
            raise RuntimeError("simulated star failure")
        return orig_award(*args, **kwargs)

    monkeypatch.setattr(stars_store, "award_stars_in_conn", fail_on_second)
    with pytest.raises(RuntimeError):
        outing_store.complete_plan(
            user.id, plan.id, CompleteOutingPlanReq(review_rating=5), stars_store=stars_store
        )
    assert outing_store.get_plan(user.id, plan.id).status == "planned"
    assert outing_store.get_place(user.id, place.id).visited_count == 0
    with open_sqlite_connection(db_path) as conn:
        assert conn.execute("SELECT COUNT(*) FROM growth_milestones WHERE user_id = ?", (user.id,)).fetchone()[0] == 0
        assert conn.execute("SELECT COUNT(*) FROM family_habit_checkins WHERE user_id = ?", (user.id,)).fetchone()[0] == 0
        assert conn.execute("SELECT COUNT(*) FROM star_events WHERE user_id = ?", (user.id,)).fetchone()[0] == 0

    # Concurrent complete race: 6 simultaneous calls -> exactly 1 commits rewards
    monkeypatch.setattr(stars_store, "award_stars_in_conn", orig_award)

    def worker(_idx: int):
        return outing_store.complete_plan(
            user.id, plan.id, CompleteOutingPlanReq(review_rating=5), stars_store=stars_store
        )

    with ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(worker, range(6)))

    fresh_wins = [r for r in results if not r.already_completed]
    assert len(fresh_wins) == 1
    assert fresh_wins[0].stars_awarded_by_child == {c1.id: 2, c2.id: 2}
    assert outing_store.get_place(user.id, place.id).visited_count == 1
    with open_sqlite_connection(db_path) as conn:
        assert conn.execute("SELECT COUNT(*) FROM growth_milestones WHERE user_id = ?", (user.id,)).fetchone()[0] == 2
        assert conn.execute("SELECT COUNT(*) FROM family_habit_checkins WHERE user_id = ?", (user.id,)).fetchone()[0] == 2
        assert conn.execute(
            "SELECT COUNT(*) FROM star_events WHERE user_id = ? AND source = 'weekend_outing'", (user.id,)
        ).fetchone()[0] == 2


def test_outing_complete_gracefully_handles_12_non_outdoor_habits(tmp_path: Path) -> None:
    db_path = tmp_path / "full_habits.db"
    outing_store = WeekendOutingStore(db_path)
    auth_repo = AuthRepository(db_path)
    repo = SQLiteLearnerRepository(db_path)
    stars_store = StarsRepository(db_path)

    user = auth_repo.register_user(
        username="full_fam", display_name="full", password_hash=hash_password("TestPass123!"),
        invite_code="", env_invite_code="", allow_local_bootstrap=True,
    )
    child = repo.create_child(user.id, display_name="多多", age_years=5.0, mode="explorer")
    with open_sqlite_connection(db_path) as conn:
        for i in range(12):
            conn.execute(
                """INSERT INTO family_habits
                   (id, user_id, child_id, title_zh, icon_key, reward_stars, is_active, sort_order, created_at, category)
                   VALUES (?, ?, ?, ?, 'star', 1, 1, ?, '2026-12-01T00:00:00', 'reading')""",
                (f"hab_{i}", user.id, child.id, f"习惯{i}", i),
            )
    plan = outing_store.create_plan(
        user.id, CreateOutingPlanReq(title_zh="周日徒步", participant_child_ids=[child.id])
    )
    res = outing_store.complete_plan(
        user.id, plan.id, CompleteOutingPlanReq(review_rating=5), stars_store=stars_store
    )
    assert res.already_completed is False
    assert res.stars_awarded_by_child == {child.id: 2}
    assert len(res.milestones_created) == 1
    assert res.habit_checkins_created == []

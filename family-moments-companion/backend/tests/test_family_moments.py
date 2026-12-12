"""Tests for Family Moments (家庭时光) default habits, idempotent check-ins, streaks & isolation."""

from __future__ import annotations

from datetime import date, timedelta
from pathlib import Path

from family_moments.api.app import create_app
from family_moments.store import FamilyMomentsStore
from fastapi.testclient import TestClient
from qinzi_hub.repository.auth_repo import AuthRepository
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


def test_family_moments_seeding_idempotent_checkin_stars_and_streak(tmp_path: Path) -> None:
    db_path = tmp_path / "moments.db"
    app = create_app(db_path=db_path)
    auth_repo = AuthRepository(db_path)
    repo = SQLiteLearnerRepository(db_path)
    stars_store = StarsRepository(db_path)
    moments_store = FamilyMomentsStore(db_path)

    client_a, user_a = _login_client(app, auth_repo, "family_a")
    client_b, _user_b = _login_client(app, auth_repo, "family_b")

    child = repo.create_child(user_a, display_name="弟弟", age_years=3.5, mode="director")

    # Initial GET seeds 4 gentle default habits
    overview_res = client_a.get(f"/api/family-moments/{child.id}")
    assert overview_res.status_code == 200
    overview = overview_res.json()
    assert overview["total_habits"] == 4
    assert overview["today_checked_count"] == 0
    first_habit = overview["habits"][0]

    # Check in today -> awards stars once; repeat check-in updates note without double stars
    chk1 = client_a.post(
        f"/api/family-moments/{child.id}/checkins",
        json={"habit_id": first_habit["id"], "note_zh": "一起读了晚安小熊"},
    )
    assert chk1.status_code == 200
    body1 = chk1.json()
    assert not body1["already_checked"]
    assert body1["stars_earned"] == first_habit["reward_stars"]
    assert stars_store.get_summary(user_a, child.id).available_stars == first_habit["reward_stars"]

    chk2 = client_a.post(
        f"/api/family-moments/{child.id}/checkins",
        json={"habit_id": first_habit["id"], "note_zh": "又读了一遍月亮兔"},
    )
    assert chk2.status_code == 200
    body2 = chk2.json()
    assert body2["already_checked"]
    assert body2["stars_earned"] == 0
    assert body2["overview"]["habits"][0]["today_note_zh"] == "又读了一遍月亮兔"

    # Streak across consecutive days
    d1 = date(2026, 12, 10)
    d2 = date(2026, 12, 11)
    moments_store.checkin_habit(user_a, child, habit_id=first_habit["id"], on_date=d1)
    res_d2 = moments_store.checkin_habit(user_a, child, habit_id=first_habit["id"], on_date=d2)
    assert res_d2.overview.streak_days >= 2

    # Custom habit create + archive + cross-tenant isolation
    custom_res = client_a.post(
        f"/api/family-moments/{child.id}/habits",
        json={
            "title_zh": "和奶奶视频问好",
            "subtitle_zh": "周末给爷爷奶奶分享新画作",
            "icon_key": "cat",
            "reward_stars": 2,
        },
    )
    assert custom_res.status_code == 201
    custom_id = custom_res.json()["id"]
    assert client_b.get(f"/api/family-moments/{child.id}").status_code == 404
    assert client_b.delete(f"/api/family-moments/{child.id}/habits/{custom_id}").status_code == 404

    del_res = client_a.delete(f"/api/family-moments/{child.id}/habits/{custom_id}")
    assert del_res.status_code == 200
    assert client_a.get(f"/api/family-moments/{child.id}").json()["total_habits"] == 4

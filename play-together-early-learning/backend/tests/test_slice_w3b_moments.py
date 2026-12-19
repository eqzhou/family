"""Comprehensive integration & boundary tests for Slice W3B."""

from __future__ import annotations

from datetime import timedelta
from pathlib import Path

from early_learning.api.app import create_app
from family_moments.domain import CheckinHabitReq
from family_moments.store import FamilyMomentsStore
from qinzi_hub.repository.auth_repo import AuthRepository
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.safety.password import hash_password
from qinzi_hub.time_utils import app_today
from w3b_support import _login_client


def test_family_moments_revoke_resign_atomic_idempotent_and_weekly_category(
    tmp_path: Path,
) -> None:
    db_path = tmp_path / "w3b_moments.db"
    app = create_app(db_path=db_path)
    auth_repo = AuthRepository(db_path)
    repo = SQLiteLearnerRepository(db_path)
    stars_store = StarsRepository(db_path)
    moments_store = FamilyMomentsStore(db_path)

    client_a, user_a = _login_client(app, auth_repo, "fm_parent_a")
    client_b, _user_b = _login_client(app, auth_repo, "fm_parent_b")
    c1 = repo.create_child(user_a, display_name="大宝", age_years=6.0, mode="explorer")
    c2 = repo.create_child(user_a, display_name="二宝", age_years=3.5, mode="director")
    today = app_today()
    yesterday = today - timedelta(days=1)

    ov1 = client_a.get(f"/api/family-moments/{c1.id}").json()
    ov2 = client_a.get(f"/api/family-moments/{c2.id}").json()
    read_habit = ov1["habits"][0]
    outdoor_habit = next(h for h in ov1["habits"] if h["category"] == "outdoor")
    assert outdoor_habit["category"] == "outdoor"

    # Check in today (+2 stars) + sync to Tiny Steps
    chk = client_a.post(
        f"/api/family-moments/{c1.id}/checkins",
        json={
            "habit_id": read_habit["id"],
            "note_zh": "共读小熊",
            "companion_role": "dad",
            "mood_tag": "cozy",
            "sync_to_growth_album": True,
        },
    )
    assert chk.status_code == 200
    assert chk.json()["stars_earned"] == read_habit["reward_stars"]
    assert stars_store.get_summary(user_a, c1.id).available_stars == read_habit["reward_stars"]
    assert client_a.get(f"/api/growth-album/{c1.id}").json()["milestone_count"] == 1

    # Clear note works
    clr = client_a.post(
        f"/api/family-moments/{c1.id}/checkins",
        json={"habit_id": read_habit["id"], "clear_note": True, "companion_role": "dad"},
    )
    assert clr.status_code == 200
    assert clr.json()["already_checked"] is True
    assert clr.json()["overview"]["habits"][0]["today_note_zh"] == ""

    # Revoke twice -> atomic & idempotent, removes synced milestone, reverts stars exactly once
    rev1 = client_a.delete(
        f"/api/family-moments/{c1.id}/checkins/{read_habit['id']}?date={today.isoformat()}"
    )
    assert rev1.status_code == 200
    assert rev1.json()["revoked"] is True
    assert rev1.json()["stars_reverted"] == read_habit["reward_stars"]
    assert stars_store.get_summary(user_a, c1.id).available_stars == 0
    assert client_a.get(f"/api/growth-album/{c1.id}").json()["milestone_count"] == 0

    rev2 = client_a.delete(
        f"/api/family-moments/{c1.id}/checkins/{read_habit['id']}?date={today.isoformat()}"
    )
    assert rev2.status_code == 200
    assert rev2.json()["revoked"] is False
    assert rev2.json()["already_revoked"] is True
    assert rev2.json()["stars_reverted"] == 0

    # Re-sign same day -> works without UNIQUE star_events conflict & restores exact stars
    resign = client_a.post(
        f"/api/family-moments/{c1.id}/checkins",
        json={"habit_id": read_habit["id"], "note_zh": "重新打卡"},
    )
    assert resign.status_code == 200
    assert resign.json()["already_checked"] is False
    assert resign.json()["stars_earned"] == read_habit["reward_stars"]
    assert stars_store.get_summary(user_a, c1.id).available_stars == read_habit["reward_stars"]

    # Spend those stars via a wish -> revoking must fail with 409 so ledger never goes negative
    cheap_wish = stars_store.create_wish(
        user_a, c1.id, title_zh="多听一首歌", cost_stars=read_habit["reward_stars"]
    )
    stars_store.redeem_wish(user_a, c1.id, cheap_wish.id)
    blocked = client_a.delete(
        f"/api/family-moments/{c1.id}/checkins/{read_habit['id']}?date={today.isoformat()}"
    )
    assert blocked.status_code == 409
    assert client_a.get(f"/api/family-moments/{c1.id}").json()["habits"][0]["checked_today"] is True

    # Yesterday backfill allowed; 2 days ago & future blocked; revoking yesterday blocked
    yest = client_a.post(
        f"/api/family-moments/{c1.id}/checkins",
        json={"habit_id": outdoor_habit["id"], "checkin_date": yesterday.isoformat(), "note_zh": "草地奔跑"},
    )
    assert yest.status_code == 200
    assert (
        client_a.post(
            f"/api/family-moments/{c1.id}/checkins",
            json={
                "habit_id": outdoor_habit["id"],
                "checkin_date": (today - timedelta(days=2)).isoformat(),
            },
        ).status_code
        == 422
    )
    assert (
        client_a.post(
            f"/api/family-moments/{c1.id}/checkins",
            json={
                "habit_id": outdoor_habit["id"],
                "checkin_date": (today + timedelta(days=1)).isoformat(),
            },
        ).status_code
        == 422
    )
    assert (
        client_a.delete(
            f"/api/family-moments/{c1.id}/checkins/{outdoor_habit['id']}?date={yesterday.isoformat()}"
        ).status_code
        == 422
    )

    # Explicit category='outdoor' drives weekly signals instead of fragile title matching
    custom_outdoor = client_a.post(
        f"/api/family-moments/{c2.id}/habits",
        json={"title_zh": "爬山探险", "category": "outdoor", "icon_key": "star", "reward_stars": 2},
    ).json()
    moments_store.checkin_habit(user_a, c2, habit_id=custom_outdoor["id"], stars_store=stars_store)
    signals = repo.get_weekly_whole_child_signals(user_a, c2.id)
    assert signals.outdoor_or_milestones_7d == 1

    # Batch check-in across two children & cross-tenant rejection
    batch_ok = client_a.post(
        "/api/family-moments/batch-checkins",
        json={
            "targets": [
                {"child_id": c1.id, "habit_id": outdoor_habit["id"]},
                {"child_id": c2.id, "habit_id": ov2["habits"][0]["id"]},
            ],
            "note_zh": "周末全家一起玩",
            "companion_role": "family",
            "mood_tag": "happy",
        },
    )
    assert batch_ok.status_code == 200
    assert batch_ok.json()["total_stars_earned"] == outdoor_habit["reward_stars"] + ov2["habits"][0]["reward_stars"]
    assert client_b.get(f"/api/family-moments/{c1.id}/history").status_code == 404

    # History endpoint returns entries; habit edit/archive/restore/reorder work
    hist = client_a.get(f"/api/family-moments/{c1.id}/history?month={today.isoformat()[:7]}")
    assert hist.status_code == 200
    assert hist.json()["total_checkins"] >= 1
    assert client_a.patch(
        f"/api/family-moments/{c2.id}/habits/{custom_outdoor['id']}",
        json={"title_zh": "森林徒步"},
    ).json()["title_zh"] == "森林徒步"
    assert client_a.delete(f"/api/family-moments/{c2.id}/habits/{custom_outdoor['id']}").status_code == 200
    assert client_a.post(f"/api/family-moments/{c2.id}/habits/{custom_outdoor['id']}/restore").status_code == 200
    assert CheckinHabitReq(habit_id="hab-1", clear_note=True).clear_note is True


def test_family_moments_revoke_rolls_back_when_star_revoke_fails(
    tmp_path: Path, monkeypatch
) -> None:
    db_path = tmp_path / "w3b_revoke_atomic.db"
    auth_repo = AuthRepository(db_path)
    repo = SQLiteLearnerRepository(db_path)
    stars_store = StarsRepository(db_path)
    moments_store = FamilyMomentsStore(db_path)
    user = auth_repo.register_user(
        username="rev_atomic",
        display_name="rev_atomic",
        password_hash=hash_password("TestPass123!"),
        invite_code="",
        env_invite_code="",
        allow_local_bootstrap=True,
    )
    child = repo.create_child(user.id, display_name="乐乐", age_years=5.0, mode="explorer")
    habit = moments_store.get_overview(user.id, child).habits[0]
    moments_store.checkin_habit(user.id, child, habit_id=habit.id, stars_store=stars_store)

    def boom(*_args, **_kwargs):
        raise RuntimeError("simulated revoke failure")

    monkeypatch.setattr(stars_store, "revoke_stars_by_source_key_in_conn", boom)
    try:
        moments_store.revoke_checkin(user.id, child, habit_id=habit.id, stars_store=stars_store)
    except RuntimeError:
        pass
    else:
        raise AssertionError("Expected simulated revoke failure")
    assert moments_store.get_overview(user.id, child).today_checked_count == 1
    assert stars_store.get_summary(user.id, child.id).available_stars == habit.reward_stars

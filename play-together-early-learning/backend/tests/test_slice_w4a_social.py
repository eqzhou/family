"""Integration, security & boundary tests for Slice W4A (Stickers, Skins, Co-Play, Wishes)."""

from __future__ import annotations

from pathlib import Path

import pytest
from early_learning.api.app import create_app
from qinzi_hub.domain.achievements import BADGE_CATALOG, JAR_SKIN_CATALOG
from qinzi_hub.domain.coplay import allocate_shared_cost
from qinzi_hub.repository.auth_repo import AuthRepository
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.repository.star_wishes_store import InsufficientStarsError
from qinzi_hub.repository.stars_store import StarsRepository
from w3b_support import _login_client


def test_allocate_shared_cost_fair_and_safe() -> None:
    assert allocate_shared_cost({"a": 10, "b": 2}, 6) == {"a": 4, "b": 2}
    assert allocate_shared_cost({"a": 5, "b": 5}, 5) == {"a": 3, "b": 2}
    assert allocate_shared_cost({"a": 0, "b": 4}, 3) == {"b": 3}
    with pytest.raises(InsufficientStarsError):
        allocate_shared_cost({"a": 2, "b": 2}, 5)


def test_sticker_album_unlock_validation_and_jar_skins(tmp_path: Path) -> None:
    assert len(BADGE_CATALOG) >= 24
    assert len(JAR_SKIN_CATALOG) == 4

    db_path = tmp_path / "w4a_stickers.db"
    app = create_app(db_path=db_path)
    auth_repo = AuthRepository(db_path)
    repo = SQLiteLearnerRepository(db_path)
    stars_store = StarsRepository(db_path)

    client_a, user_a = _login_client(app, auth_repo, "w4a_stk_a")
    client_b, user_b = _login_client(app, auth_repo, "w4a_stk_b")
    child_a = repo.create_child(user_a, display_name="姐姐", age_years=6.0, mode="explorer")
    _child_b = repo.create_child(user_b, display_name="邻娃", age_years=5.0, mode="explorer")

    # Cross-family blocked
    assert client_b.get(f"/api/children/{child_a.id}/sticker-album").status_code == 404
    assert (
        client_b.put(
            f"/api/children/{child_a.id}/sticker-board",
            json={"active_scene": "forest", "active_jar_skin": "honey", "placements": []},
        ).status_code
        == 404
    )

    # Fresh child has 0 badges unlocked and only honey skin unlocked
    album0 = client_a.get(f"/api/children/{child_a.id}/sticker-album").json()
    assert album0["unlocked_badge_count"] == 0
    assert album0["active_jar_skin"] == "honey"

    # Reject locked badge placement (403), locked skin (403), unknown badge (422), bad coords (422)
    assert (
        client_a.put(
            f"/api/children/{child_a.id}/sticker-board",
            json={
                "active_scene": "forest",
                "active_jar_skin": "honey",
                "placements": [
                    {"id": "p1", "badge_id": "stars_100", "scene": "forest", "x_pct": 50, "y_pct": 50}
                ],
            },
        ).status_code
        == 403
    )
    assert (
        client_a.put(
            f"/api/children/{child_a.id}/sticker-board",
            json={"active_scene": "forest", "active_jar_skin": "galaxy", "placements": []},
        ).status_code
        == 403
    )
    assert (
        client_a.put(
            f"/api/children/{child_a.id}/sticker-board",
            json={
                "active_scene": "forest",
                "active_jar_skin": "honey",
                "placements": [
                    {"id": "p1", "badge_id": "no_such_badge", "scene": "forest", "x_pct": 50, "y_pct": 50}
                ],
            },
        ).status_code
        == 422
    )
    assert (
        client_a.put(
            f"/api/children/{child_a.id}/sticker-board",
            json={
                "active_scene": "forest",
                "active_jar_skin": "honey",
                "placements": [
                    {"id": "p1", "badge_id": "first_star", "scene": "forest", "x_pct": 120, "y_pct": 50}
                ],
            },
        ).status_code
        == 422
    )

    # Award 20 stars + bedtime read -> unlocks first_star, stars_20, galaxy & moon skins
    stars_store.award_stars(user_a, child_a.id, delta=20, source="parent_bonus", reason_zh="夸奖")
    stars_store.award_stars(user_a, child_a.id, delta=1, source="bedtime_read", reason_zh="晚安故事")
    album1 = client_a.get(f"/api/children/{child_a.id}/sticker-album").json()
    unlocked_ids = {b["id"] for b in album1["badges"] if b["unlocked"]}
    assert {"first_star", "stars_20"}.issubset(unlocked_ids)
    unlocked_skins = {s["id"] for s in album1["jar_skins"] if s["unlocked"]}
    assert {"honey", "galaxy", "moon"}.issubset(unlocked_skins)

    # Save unlocked sticker placement + galaxy skin and verify bootstrap reflects it
    saved = client_a.put(
        f"/api/children/{child_a.id}/sticker-board",
        json={
            "active_scene": "sky",
            "active_jar_skin": "galaxy",
            "placements": [
                {
                    "id": "pl_1",
                    "badge_id": "stars_20",
                    "scene": "sky",
                    "x_pct": 42.5,
                    "y_pct": 60.0,
                    "scale": 1.2,
                    "rotation": -5,
                }
            ],
        },
    )
    assert saved.status_code == 200, saved.text
    assert saved.json()["active_jar_skin"] == "galaxy"
    assert saved.json()["active_scene"] == "sky"
    assert len(saved.json()["placements"]) == 1

    boot = client_a.get("/api/bootstrap").json()
    assert boot["star_jar_skins"][child_a.id] == "galaxy"


def test_coplay_dual_safe_awards_idempotency_cap_and_isolation(tmp_path: Path) -> None:
    db_path = tmp_path / "w4a_coplay.db"
    app = create_app(db_path=db_path)
    auth_repo = AuthRepository(db_path)
    repo = SQLiteLearnerRepository(db_path)

    client_a, user_a = _login_client(app, auth_repo, "w4a_cp_a")
    client_b, user_b = _login_client(app, auth_repo, "w4a_cp_b")
    c1 = repo.create_child(user_a, display_name="大宝", age_years=6.0, mode="explorer", english_stage="E1")
    c2 = repo.create_child(user_a, display_name="二宝", age_years=3.5, mode="explorer", math_stage="M0")
    other = repo.create_child(user_b, display_name="别家娃", age_years=5.0, mode="explorer")

    # Reject same child & cross-family
    assert (
        client_a.post(
            "/api/coplay/rounds", json={"teacher_id": c1.id, "learner_id": c1.id, "kind": "vocab"}
        ).status_code
        == 422
    )
    assert (
        client_a.post(
            "/api/coplay/rounds", json={"teacher_id": c1.id, "learner_id": other.id, "kind": "vocab"}
        ).status_code
        == 404
    )

    # Vocab round produces 3 distinct icon_keys
    r_res = client_a.post(
        "/api/coplay/rounds", json={"teacher_id": c1.id, "learner_id": c2.id, "kind": "vocab"}
    )
    assert r_res.status_code == 201
    round_data = r_res.json()
    assert len(round_data["choices"]) == 3
    assert len({ch["icon_key"] for ch in round_data["choices"]}) == 3
    rid = round_data["round_id"]
    right_id = round_data["challenge_key"]
    wrong_id = next(ch["id"] for ch in round_data["choices"] if ch["id"] != right_id)

    # Cross-family answer rejected
    assert (
        client_b.post(f"/api/coplay/rounds/{rid}/answer", json={"choice_id": right_id}).status_code
        == 404
    )

    # Wrong answer gives 0 stars and leaves round open
    wrong = client_a.post(f"/api/coplay/rounds/{rid}/answer", json={"choice_id": wrong_id}).json()
    assert wrong["correct"] is False
    assert wrong["teacher_delta"] == 0
    assert wrong["learner_delta"] == 0

    # Correct answer awards +1 to BOTH siblings
    ok = client_a.post(f"/api/coplay/rounds/{rid}/answer", json={"choice_id": right_id}).json()
    assert ok["correct"] is True
    assert ok["duplicate"] is False
    assert ok["teacher_delta"] == 1
    assert ok["learner_delta"] == 1

    # Replay never double-awards
    dup = client_a.post(f"/api/coplay/rounds/{rid}/answer", json={"choice_id": right_id}).json()
    assert dup["duplicate"] is True
    assert dup["teacher_delta"] == 0
    assert dup["learner_delta"] == 0

    # Daily soft cap (6 stars/day per child) kicks in on 7th round
    for _ in range(6):
        nr = client_a.post(
            "/api/coplay/rounds", json={"teacher_id": c1.id, "learner_id": c2.id, "kind": "number"}
        ).json()
        ans = client_a.post(
            f"/api/coplay/rounds/{nr['round_id']}/answer", json={"choice_id": nr["challenge_key"]}
        ).json()
    assert ans["teacher_capped"] is True
    assert ans["learner_capped"] is True
    assert ans["teacher_delta"] == 0
    assert ans["learner_delta"] == 0

    # Sibling co-play unlocks coplay_1 badge
    album = client_a.get(f"/api/children/{c1.id}/sticker-album").json()
    assert any(b["id"] == "coplay_1" and b["unlocked"] for b in album["badges"])


def test_family_shared_wishes_fair_redeem_pin_and_isolation(tmp_path: Path) -> None:
    db_path = tmp_path / "w4a_wishes.db"
    app = create_app(db_path=db_path)
    auth_repo = AuthRepository(db_path)
    repo = SQLiteLearnerRepository(db_path)
    stars_store = StarsRepository(db_path)

    client_a, user_a = _login_client(app, auth_repo, "w4a_wish_a")
    client_b, _user_b = _login_client(app, auth_repo, "w4a_wish_b")
    c1 = repo.create_child(user_a, display_name="姐姐", age_years=6.0, mode="explorer")
    c2 = repo.create_child(user_a, display_name="弟弟", age_years=4.0, mode="explorer")

    # Default shared wish exists
    init_bundle = client_a.get("/api/coplay/family-wishes").json()
    assert len(init_bundle["wishes"]) == 1

    # Create custom shared wish needing 10 stars
    created = client_a.post(
        "/api/parent/family-wishes", json={"title_zh": "周末去海洋馆", "target_stars": 10}
    )
    assert created.status_code == 201
    wish_id = created.json()["wish"]["id"]

    # Cross-family delete/redeem rejected
    assert client_b.delete(f"/api/parent/family-wishes/{wish_id}").status_code == 404
    assert client_b.post(f"/api/parent/family-wishes/{wish_id}/redeem").status_code == 404

    # Insufficient stars -> 409
    assert client_a.post(f"/api/parent/family-wishes/{wish_id}/redeem").status_code == 409

    # Award 8 + 4 = 12 stars
    stars_store.award_stars(user_a, c1.id, delta=8, source="parent_bonus", reason_zh="测试")
    stars_store.award_stars(user_a, c2.id, delta=4, source="parent_bonus", reason_zh="测试")

    # Turn on PIN lock -> redeem without PIN rejected (403)
    assert client_a.put("/api/parent/pin", json={"new_pin": "2468"}).status_code == 200
    assert client_a.patch("/api/parent/pin/lock", json={"enabled": True, "pin": "2468"}).status_code == 200
    assert client_a.post(f"/api/parent/family-wishes/{wish_id}/redeem", json={}).status_code == 403

    # Redeem with valid PIN -> deducts 6 from c1 & 4 from c2 atomically
    ok = client_a.post(
        f"/api/parent/family-wishes/{wish_id}/redeem", json={"parent_pin": "2468"}
    )
    assert ok.status_code == 200, ok.text
    body = ok.json()
    assert body["wish"]["redeemed_count"] == 1
    assert sum(body["deductions"].values()) == 10
    assert body["deductions"][c1.id] == 6
    assert body["deductions"][c2.id] == 4
    assert body["bundle"]["total_available_stars"] == 2

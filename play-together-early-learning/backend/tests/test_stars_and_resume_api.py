"""End-to-end API tests for Star Jar, Family Wishes, and restart-resilient Continue Learning."""

from __future__ import annotations

from pathlib import Path

from auth_test_support import (
    TEST_PASSWORD,
    TEST_USERNAME,
    authenticated_client,
)
from auth_test_support import create_seeded_app as create_app
from fastapi.testclient import TestClient


def test_mission_resume_across_restart_and_automatic_star_awards(tmp_path: Path) -> None:
    db_path = tmp_path / "resume_stars.db"
    app1 = create_app(db_path=db_path)
    client1 = authenticated_client(app1)

    boot = client1.get("/api/bootstrap").json()
    assert "sister" in boot["star_summaries"]
    assert boot["star_summaries"]["sister"]["available_stars"] == 0
    assert boot["resume_states"]["sister"] is None

    # Start a math mission and complete step 0
    started = client1.post("/api/sessions/start", json={"child_id": "sister", "track": "math"})
    assert started.status_code == 200
    sess = started.json()
    assert sess["resumed"] is False
    assert sess["current_step_idx"] == 0
    step0 = sess["steps"][0]
    ans0 = (
        step0["math_problem"]["expected_answer"]
        if step0["math_problem"]
        else str(step0["buggy_robot"]["buggy_step_index"])
    )
    sub0 = client1.post(
        f"/api/sessions/{sess['session_id']}/submit",
        json={"step_id": step0["step_id"], "answer": ans0, "attempt_number": 1},
    )
    assert sub0.status_code == 200
    assert sub0.json()["correct"] is True
    assert sub0.json()["stars_earned"] == 1

    # Simulate container restart with brand-new app instance pointing to same SQLite DB
    app2 = create_app(db_path=db_path)
    client2 = TestClient(app2, headers={"X-Requested-With": "fetch", "Origin": "http://testserver"})
    login = client2.post("/api/auth/login", json={"username": TEST_USERNAME, "password": TEST_PASSWORD})
    assert login.status_code == 200

    # Bootstrap immediately reflects saved resume pointer & earned star
    boot2 = client2.get("/api/bootstrap").json()
    assert boot2["star_summaries"]["sister"]["available_stars"] == 1
    assert boot2["resume_states"]["sister"]["studio"] == "math"
    assert boot2["resume_states"]["sister"]["cursor"]["step_idx"] == 1

    # Calling start with resume=True restores the exact same session at step 1!
    resumed = client2.post(
        "/api/sessions/start", json={"child_id": "sister", "track": "math", "resume": True}
    )
    assert resumed.status_code == 200
    resumed_sess = resumed.json()
    assert resumed_sess["session_id"] == sess["session_id"]
    assert resumed_sess["resumed"] is True
    assert resumed_sess["current_step_idx"] == 1

    # Complete all remaining steps on the restarted server
    for step in resumed_sess["steps"][1:]:
        ans = (
            step["math_problem"]["expected_answer"]
            if step["math_problem"]
            else str(step["buggy_robot"]["buggy_step_index"])
        )
        res = client2.post(
            f"/api/sessions/{resumed_sess['session_id']}/submit",
            json={"step_id": step["step_id"], "answer": ans, "attempt_number": 1},
        )
        assert res.status_code == 200

    # All steps (1 each) + completion bonus (+2) persisted!
    stars_after = client2.get("/api/children/sister/stars").json()
    assert stars_after["summary"]["available_stars"] == len(resumed_sess["steps"]) + 2

    # Starting again with resume=True after completion yields a fresh mission
    fresh = client2.post(
        "/api/sessions/start", json={"child_id": "sister", "track": "math", "resume": True}
    )
    assert fresh.status_code == 200
    assert fresh.json()["session_id"] != sess["session_id"]
    assert fresh.json()["resumed"] is False


def test_stars_wishes_resume_api_and_tenant_isolation(tmp_path: Path) -> None:
    app = create_app(db_path=tmp_path / "progress_api.db")
    alice = authenticated_client(app)

    # Client award with idempotency
    a1 = alice.post(
        "/api/children/sister/stars/award",
        json={
            "source": "storybook_read",
            "delta": 2,
            "reason_zh": "读完《女娲补天》",
            "source_key": "book:nuwa:2026-12-11",
        },
    )
    assert a1.status_code == 200 and a1.json()["delta_applied"] == 2
    a2 = alice.post(
        "/api/children/sister/stars/award",
        json={
            "source": "storybook_read",
            "delta": 2,
            "reason_zh": "读完《女娲补天》",
            "source_key": "book:nuwa:2026-12-11",
        },
    )
    assert a2.status_code == 200 and a2.json()["duplicate"] is True

    # Disallowed client source rejected (422)
    bad = alice.post(
        "/api/children/sister/stars/award",
        json={"source": "parent_bonus", "delta": 2, "reason_zh": "hack"},
    )
    assert bad.status_code == 422

    # Parent manual bonus & whitespace rejection
    assert (
        alice.post(
            "/api/parent/children/sister/stars/bonus",
            json={"delta": 2, "reason_zh": "   "},
        ).status_code
        == 422
    )
    assert (
        alice.post(
            "/api/parent/children/sister/wishes",
            json={"title_zh": "   ", "cost_stars": 5},
        ).status_code
        == 422
    )
    bonus = alice.post(
        "/api/parent/children/sister/stars/bonus",
        json={"delta": 10, "reason_zh": "主动收拾积木"},
    )
    assert bonus.status_code == 200 and bonus.json()["summary"]["available_stars"] == 12

    wish = alice.post(
        "/api/parent/children/sister/wishes",
        json={"title_zh": "周末去海洋馆", "cost_stars": 10, "icon_key": "frog"},
    )
    assert wish.status_code == 201
    wish_id = wish.json()["id"]

    redeem = alice.post(f"/api/parent/children/sister/wishes/{wish_id}/redeem")
    assert redeem.status_code == 200
    assert redeem.json()["summary"]["available_stars"] == 2
    assert redeem.json()["wish"]["redeemed_count"] == 1

    # Inline edit preserves redeemed_count
    edited = alice.patch(
        f"/api/parent/children/sister/wishes/{wish_id}",
        json={"title_zh": "周末去海洋馆看企鹅", "cost_stars": 12},
    )
    assert edited.status_code == 200
    assert edited.json()["title_zh"] == "周末去海洋馆看企鹅"
    assert edited.json()["cost_stars"] == 12
    assert edited.json()["redeemed_count"] == 1

    # Second redeem fails with 409 Insufficient Stars
    redeem_again = alice.post(f"/api/parent/children/sister/wishes/{wish_id}/redeem")
    assert redeem_again.status_code == 409

    # Studio resume upsert + theater auto-star
    up = alice.put(
        "/api/children/sister/resume/storybook",
        json={
            "title_zh": "短篇绘本屋",
            "subtitle_zh": "《女娲补天》第 4/7 页",
            "cursor": {"book_id": "bk-nuwa", "page_idx": 3, "total_pages": 7},
        },
    )
    assert up.status_code == 200 and up.json()["cursor"]["page_idx"] == 3

    rp = alice.post(
        "/api/english/sister/roleplay/reply",
        json={"scenario_id": "fruit_shop", "child_utterance": "Two apples please!", "act_number": 3},
    )
    assert rp.status_code == 200 and rp.json()["stars_earned"] == 4  # act (+1) + finale (+3)

    # Bedtime tale creation awards +2 stars
    tale = alice.post(
        "/api/bedtime/sister/tales",
        json={"series_id": "moon_bunny", "child_day_memory": "今天画了彩虹", "mood": "cozy"},
    )
    assert tale.status_code == 201
    final_stars = alice.get("/api/children/sister/stars").json()["summary"]["available_stars"]
    assert final_stars == 8  # 2 remaining + 4 theater + 2 bedtime

    # Parent dashboard exposes star_summaries and wishes_by_child
    dash = alice.get("/api/parent/dashboard").json()
    assert dash["star_summaries"]["sister"]["available_stars"] == 8
    assert any(w["id"] == wish_id for w in dash["wishes_by_child"]["sister"])

    # Second user cannot access alice's child stars, wishes, or resume state
    invite = alice.post("/api/admin/invites", json={"note": "bob", "max_uses": 1}).json()["invite"]["code"]
    bob = TestClient(app, headers={"X-Requested-With": "fetch", "Origin": "http://testserver"})
    reg = bob.post(
        "/api/auth/register",
        json={
            "username": "bob_family",
            "password": "BobPassword123",
            "display_name": "Bob",
            "invite_code": invite,
        },
    )
    assert reg.status_code == 201, reg.text
    assert bob.get("/api/children/sister/stars").status_code == 404
    assert bob.get("/api/children/sister/resume").status_code == 404
    assert bob.post(f"/api/parent/children/sister/wishes/{wish_id}/redeem").status_code == 404

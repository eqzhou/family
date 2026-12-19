"""Integration tests for mounted Parent PIN, Tiny Steps, Family Moments, and Vocab Wall stars."""

from __future__ import annotations

from pathlib import Path

from auth_api_support import accounts, add_child


def test_mounted_parent_pin_vocab_stars_and_companion_modules(tmp_path: Path) -> None:
    _, alice, bob, _, _, _ = accounts(tmp_path)
    child_id = add_child(bob)

    # 1. Bootstrap includes parent_pin_status
    boot = bob.get("/api/bootstrap").json()
    assert boot["parent_pin_status"] == {"is_custom_pin": False, "console_lock_enabled": False}

    # 2. Customize Parent PIN + enable console lock + verify PIN
    pin_res = bob.put("/api/parent/pin", json={"new_pin": "6543"})
    assert pin_res.status_code == 200
    assert pin_res.json()["is_custom_pin"] is True

    lock_res = bob.patch("/api/parent/pin/lock", json={"enabled": True, "pin": "6543"})
    assert lock_res.status_code == 200
    assert lock_res.json()["console_lock_enabled"] is True

    assert bob.post("/api/parent/pin/verify", json={"pin": "0000"}).json()["verified"] is False
    assert bob.post("/api/parent/pin/verify", json={"pin": "6543"}).json()["verified"] is True

    # 3. Vocab Wall client star award works and respects client source allowlist
    award_res = bob.post(
        f"/api/children/{child_id}/stars/award",
        json={"source": "vocab_wall", "delta": 1, "reason_zh": "单词墙听音找卡·apple"},
    )
    assert award_res.status_code == 200
    assert award_res.json()["delta_applied"] == 1

    # 4. Tiny Steps & Family Moments share Star Jar ledger and isolate tenants
    mls_res = bob.post(
        f"/api/growth-album/{child_id}/milestones",
        json={"category": "first_time", "title_zh": "第一次独立拼完 100 块拼图"},
    )
    assert mls_res.status_code == 201
    assert mls_res.json()["stars_earned"] == 1

    moments = bob.get(f"/api/family-moments/{child_id}").json()
    habit_id = moments["habits"][0]["id"]
    chk = bob.post(
        f"/api/family-moments/{child_id}/checkins",
        json={"habit_id": habit_id, "note_zh": "睡前一起讲故事"},
    )
    assert chk.status_code == 200
    assert chk.json()["stars_earned"] >= 1

    assert alice.get(f"/api/growth-album/{child_id}").status_code == 404
    assert alice.get(f"/api/family-moments/{child_id}").status_code == 404

    # 5. Child deletion requires Parent PIN when console lock is enabled, then cascades cleanly
    assert bob.delete(f"/api/parent/children/{child_id}").status_code == 403
    del_child = bob.delete(f"/api/parent/children/{child_id}", headers={"X-Parent-Pin": "6543"})
    assert del_child.status_code == 200
    assert bob.get(f"/api/growth-album/{child_id}").status_code == 404
    assert bob.get(f"/api/family-moments/{child_id}").status_code == 404

    # 6. Repeated wrong PIN attempts trigger 429 anti-brute-force rate limiting
    statuses = [
        bob.post("/api/parent/pin/verify", json={"pin": "0000"}).status_code for _ in range(8)
    ]
    assert 429 in statuses

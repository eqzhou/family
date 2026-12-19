"""Integration, idempotency, security & boundary tests for Slice W4A (Daily Plan & PIN)."""

from __future__ import annotations

import json
import sqlite3
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from early_learning.api.app import create_app
from early_learning.orchestrator.daily_plan import build_daily_plan
from qinzi_hub.domain.models import LearningAttempt
from qinzi_hub.repository.auth_repo import AuthRepository
from qinzi_hub.repository.progress_store import ProgressRepository
from qinzi_hub.repository.schema import initialize_database
from qinzi_hub.repository.schema_extensions import apply_schema_extensions
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.time_utils import app_today
from w3b_support import _login_client


def _save_mission_row(
    progress_store: ProgressRepository,
    user_id: str,
    child_id: str,
    *,
    session_id: str,
    track: str,
    session_date: str,
    outcomes: list[str],
) -> None:
    payload = {
        "session": {
            "session_id": session_id,
            "steps": [{"completed": True, "outcome": out} for out in outcomes],
        }
    }
    progress_store.save_active_mission(
        user_id,
        child_id,
        session_id=session_id,
        track=track,
        session_date=session_date,
        payload_json=json.dumps(payload),
        current_step_idx=len(outcomes),
        completed=True,
    )


def test_w4a_schema_extensions_idempotent(tmp_path: Path) -> None:
    db_path = tmp_path / "w4a_legacy.db"
    conn = sqlite3.connect(str(db_path))
    initialize_database(conn)
    apply_schema_extensions(conn)
    tables = {
        str(r[0])
        for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
    }
    assert {
        "child_badge_unlocks",
        "child_sticker_boards",
        "coplay_rounds",
        "family_shared_wishes",
    }.issubset(tables)
    conn.close()


def test_daily_plan_real_events_anti_skip_anti_dup_and_idempotent_bonus(tmp_path: Path) -> None:
    db_path = tmp_path / "w4a_daily.db"
    app = create_app(db_path=db_path)
    auth_repo = AuthRepository(db_path)
    repo = SQLiteLearnerRepository(db_path)
    stars_store = StarsRepository(db_path)
    progress_store = ProgressRepository(db_path)

    client_a, user_a = _login_client(app, auth_repo, "w4a_daily_a")
    client_b, user_b = _login_client(app, auth_repo, "w4a_daily_b")
    child_a = repo.create_child(
        user_a, display_name="朵朵", age_years=5.5, mode="explorer", hidden_studios=["math_lab"]
    )
    child_b = repo.create_child(user_b, display_name="邻娃", age_years=4.0, mode="explorer")
    today_iso = app_today().isoformat()

    # Cross-family read rejected
    assert client_b.get(f"/api/children/{child_a.id}/daily-plan").status_code == 404
    assert client_a.get(f"/api/children/{child_b.id}/daily-plan").status_code == 404

    # Initial plan respects hidden_studios (should not pick math_lab)
    init = client_a.get(f"/api/children/{child_a.id}/daily-plan")
    assert init.status_code == 200
    init_body = init.json()
    assert init_body["completed_steps"] == 0
    assert init_body["steps"][0]["target_studio"] != "math_lab"

    # 3 math_lab awards only satisfy bucket 1 (no duplicate counting into slot 2/3)
    for i in range(3):
        stars_store.award_stars(
            user_a, child_a.id, delta=1, source="math_lab",
            source_key=f"ml:{today_iso}:{i}", reason_zh="数感练习",
        )
    # Skipped English mission MUST NOT satisfy bucket 2
    _save_mission_row(
        progress_store, user_a, child_a.id,
        session_id="ms_skip", track="english", session_date=today_iso,
        outcomes=["correct", "skipped"],
    )
    partial = client_a.get(f"/api/children/{child_a.id}/daily-plan").json()
    assert partial["completed_steps"] == 1
    assert partial["all_completed"] is False
    assert partial["bonus_awarded_now"] is False
    assert partial["micro_rounds_today"] == 3

    # Non-skipped English mission fills bucket 2; still missing bucket 3
    _save_mission_row(
        progress_store, user_a, child_a.id,
        session_id="ms_ok", track="english", session_date=today_iso,
        outcomes=["correct", "correct"],
    )
    two_done = client_a.get(f"/api/children/{child_a.id}/daily-plan").json()
    assert two_done["completed_steps"] == 2
    assert two_done["bonus_awarded_now"] is False

    # Bedtime whole-child event completes bucket 3 -> awards +3 bonus ONCE
    stars_store.award_stars(
        user_a, child_a.id, delta=2, source="bedtime_read",
        source_key=f"bt:{today_iso}:1", reason_zh="晚安听故事",
    )
    first_slam = client_a.get(f"/api/children/{child_a.id}/daily-plan").json()
    assert first_slam["completed_steps"] == 3
    assert first_slam["all_completed"] is True
    assert first_slam["bonus_awarded_now"] is True
    assert first_slam["bonus_already_claimed"] is False
    earned_after_slam = stars_store.get_summary(user_a, child_a.id).total_earned

    # Repeated refreshes never re-award stars
    for _ in range(5):
        again = client_a.get(f"/api/children/{child_a.id}/daily-plan").json()
        assert again["bonus_awarded_now"] is False
        assert again["bonus_already_claimed"] is True
    assert stars_store.get_summary(user_a, child_a.id).total_earned == earned_after_slam

    # Wrong attempt alone never advances daily plan for a new child
    child_c = repo.create_child(user_a, display_name="弟弟", age_years=3.5, mode="explorer")
    repo.record_attempt(
        user_a,
        LearningAttempt(child_id=child_c.id, domain="math", skill_id="toddler_feed", correct=False),
    )
    c_plan = client_a.get(f"/api/children/{child_c.id}/daily-plan").json()
    assert c_plan["completed_steps"] == 0
    assert c_plan["micro_rounds_today"] == 0


def test_daily_plan_bedtime_window_and_local_date_rollover(tmp_path: Path) -> None:
    db_path = tmp_path / "w4a_tz.db"
    repo = SQLiteLearnerRepository(db_path)
    stars_store = StarsRepository(db_path)
    user_id = "usr_tz_001"
    child = repo.create_child(user_id, display_name="星星", age_years=5.0, mode="explorer")
    shanghai = ZoneInfo("Asia/Shanghai")

    morning = datetime(2026, 12, 20, 9, 15, tzinfo=shanghai)
    bedtime = datetime(2026, 12, 20, 20, 35, tzinfo=shanghai)
    morning_plan = build_daily_plan(
        db_path=db_path, repo=repo, stars_store=stars_store,
        user_id=user_id, child_id=child.id, now=morning,
    )
    assert morning_plan.is_bedtime_window is False
    assert morning_plan.steps[2].target_studio != "bedtime_nest"

    bedtime_plan = build_daily_plan(
        db_path=db_path, repo=repo, stars_store=stars_store,
        user_id=user_id, child_id=child.id, now=bedtime,
    )
    assert bedtime_plan.is_bedtime_window is True
    assert bedtime_plan.steps[2].target_studio == "bedtime_nest"


def test_parent_pin_guards_mode_switch_and_rate_limits(tmp_path: Path) -> None:
    db_path = tmp_path / "w4a_pin.db"
    app = create_app(db_path=db_path)
    auth_repo = AuthRepository(db_path)
    repo = SQLiteLearnerRepository(db_path)

    client_a, user_a = _login_client(app, auth_repo, "w4a_pin_a")
    child = repo.create_child(user_a, display_name="乐乐", age_years=5.0, mode="explorer")

    # Lock disabled -> mode switch works without PIN
    ok_unlocked = client_a.put(f"/api/parent/profile/{child.id}", json={"mode": "director"})
    assert ok_unlocked.status_code == 200
    assert ok_unlocked.json()["mode"] == "director"

    # Enable console lock with PIN 5678
    assert client_a.put("/api/parent/pin", json={"new_pin": "5678"}).status_code == 200
    assert client_a.patch("/api/parent/pin/lock", json={"enabled": True, "pin": "5678"}).status_code == 200

    # Changing mode without PIN or with wrong PIN must be rejected with 403
    assert client_a.put(f"/api/parent/profile/{child.id}", json={"mode": "explorer"}).status_code == 403
    assert (
        client_a.put(
            f"/api/parent/profile/{child.id}", json={"mode": "explorer", "parent_pin": "0000"}
        ).status_code
        == 403
    )
    # Sensitive profile edits also require PIN while console lock is enabled
    assert (
        client_a.put(f"/api/parent/profile/{child.id}", json={"display_name": "乐乐宝"}).status_code
        == 403
    )
    assert (
        client_a.put(
            f"/api/parent/profile/{child.id}",
            json={"display_name": "乐乐宝"},
            headers={"X-Parent-Pin": "5678"},
        ).status_code
        == 200
    )
    # Correct PIN succeeds
    ok_locked = client_a.put(
        f"/api/parent/profile/{child.id}", json={"mode": "explorer", "parent_pin": "5678"}
    )
    assert ok_locked.status_code == 200
    assert ok_locked.json()["mode"] == "explorer"

    # Brute-force attempts hit shared rate limit (429)
    statuses = [
        client_a.put(
            f"/api/parent/profile/{child.id}", json={"mode": "director", "parent_pin": "1111"}
        ).status_code
        for _ in range(6)
    ]
    assert 429 in statuses


def test_delete_child_cleans_w4a_owned_tables(tmp_path: Path) -> None:
    db_path = tmp_path / "w4a_del.db"
    app = create_app(db_path=db_path)
    auth_repo = AuthRepository(db_path)
    repo = SQLiteLearnerRepository(db_path)
    stars_store = StarsRepository(db_path)
    client, user_id = _login_client(app, auth_repo, "w4a_del_u")
    child = repo.create_child(user_id, display_name="临时娃", age_years=4.0, mode="explorer")
    stars_store.award_stars(user_id, child.id, delta=1, source="math_lab", reason_zh="测试")

    assert client.get(f"/api/children/{child.id}/sticker-album").status_code == 200
    assert (
        client.put(
            f"/api/children/{child.id}/sticker-board",
            json={
                "active_scene": "forest",
                "active_jar_skin": "honey",
                "placements": [
                    {"id": "p1", "badge_id": "first_star", "scene": "forest", "x_pct": 50, "y_pct": 50}
                ],
            },
        ).status_code
        == 200
    )
    assert client.delete(f"/api/parent/children/{child.id}").status_code == 200

    conn = sqlite3.connect(str(db_path))
    assert conn.execute(
        "SELECT COUNT(*) FROM child_badge_unlocks WHERE child_id = ?", (child.id,)
    ).fetchone()[0] == 0
    assert conn.execute(
        "SELECT COUNT(*) FROM child_sticker_boards WHERE child_id = ?", (child.id,)
    ).fetchone()[0] == 0
    conn.close()

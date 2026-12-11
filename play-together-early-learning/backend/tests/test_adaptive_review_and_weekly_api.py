"""HTTP and curriculum integration tests for spaced-repetition review & parent weekly summary."""

from __future__ import annotations

from datetime import timedelta
from pathlib import Path

from auth_api_support import accounts, add_child
from early_learning.agents.tutor_agents import PlannerAgent
from early_learning.english_engine.vocabulary import select_i_plus_one_words
from qinzi_hub.domain.models import MasteryRecord
from qinzi_hub.repository.sqlite_conn import open_sqlite_connection
from qinzi_hub.time_utils import app_today


def test_review_queue_and_weekly_summary_endpoints_with_tenant_isolation(tmp_path: Path) -> None:
    _, alice, bob, _, member, _ = accounts(tmp_path)
    child_id = add_child(bob)
    today = app_today()
    overdue_iso = f"{(today - timedelta(days=5)).isoformat()}T10:00:00+08:00"
    fresh_iso = f"{today.isoformat()}T09:00:00+08:00"

    with open_sqlite_connection(tmp_path / "api.db") as conn:
        conn.executemany(
            """INSERT INTO mastery
            (user_id, child_id, domain, skill_id, level, streak, wrong_streak,
             total_attempts, correct_attempts, needs_review, last_practiced, listen_count)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            [
                (member["id"], child_id, "math", "count_1_5", 1, 1, 0, 3, 3, 0, overdue_iso, 0),
                (member["id"], child_id, "math", "subitize_5", 2, 0, 0, 6, 6, 0, fresh_iso, 0),
                (member["id"], child_id, "english", "apple", 1, 1, 0, 3, 3, 0, overdue_iso, 2),
                (member["id"], child_id, "english", "banana", 2, 1, 0, 5, 5, 0, fresh_iso, 1),
            ],
        )
        conn.executemany(
            """INSERT INTO daily_sessions
            (user_id, child_id, session_date, elapsed_seconds, bonus_seconds, completed_missions)
            VALUES (?, ?, ?, ?, 0, ?)""",
            [
                (member["id"], child_id, (today - timedelta(days=9)).isoformat(), 240, 1),
                (member["id"], child_id, (today - timedelta(days=1)).isoformat(), 480, 2),
                (member["id"], child_id, today.isoformat(), 180, 1),
            ],
        )

    # Review queue endpoint returns overdue math + English items and enforces tenant isolation
    queue_res = bob.get(f"/api/children/{child_id}/review-queue")
    assert queue_res.status_code == 200
    queue = queue_res.json()
    assert queue["due_total"] == 2
    assert queue["math_due_count"] == 1
    assert queue["english_due_count"] == 1
    assert queue["math_due"][0]["skill_id"] == "count_1_5"
    assert queue["math_due"][0]["due_reason"] == "overdue"
    assert queue["english_due"][0]["skill_id"] == "apple"
    assert alice.get(f"/api/children/{child_id}/review-queue").status_code == 404

    # Bootstrap & Parent Dashboard embed the same review_queues snapshot
    boot_queue = bob.get("/api/bootstrap").json()["review_queues"][child_id]
    dash_queue = bob.get("/api/parent/dashboard").json()["review_queues"][child_id]
    assert boot_queue["due_total"] == dash_queue["due_total"] == 2

    # Weekly summary endpoint aggregates 7-day + WoW deltas and enforces tenant isolation
    weekly_res = bob.get(f"/api/parent/children/{child_id}/weekly-summary")
    assert weekly_res.status_code == 200
    weekly = weekly_res.json()
    assert weekly["active_days"] == 2
    assert weekly["total_elapsed_seconds"] == 660
    assert weekly["total_completed_missions"] == 3
    assert weekly["prev_week_elapsed_seconds"] == 240
    assert weekly["elapsed_delta_seconds"] == 420
    assert weekly["due_review_count"] == 2
    assert weekly["share_text_zh"]
    assert alice.get(f"/api/parent/children/{child_id}/weekly-summary").status_code == 404

    # Starting an English mission prioritizes the overdue word "apple" automatically
    eng_sess = bob.post("/api/sessions/start", json={"child_id": child_id, "track": "english"})
    assert eng_sess.status_code == 200
    answer_words = [step["english_activity"]["answer_word_id"] for step in eng_sess.json()["steps"]]
    assert "apple" in answer_words

    # Starting a Math mission prioritizes the overdue skill "count_1_5" first
    math_sess = bob.post("/api/sessions/start", json={"child_id": child_id, "track": "math"})
    assert math_sess.status_code == 200
    first_math = math_sess.json()["steps"][0]["math_problem"]["skill_id"]
    assert first_math == "count_1_5"


def test_planner_and_vocab_selector_honor_spaced_repetition_priority() -> None:
    today = app_today()
    overdue_iso = f"{(today - timedelta(days=6)).isoformat()}T10:00:00+08:00"
    fresh_iso = f"{today.isoformat()}T10:00:00+08:00"
    mastery = [
        MasteryRecord(
            child_id="c1", domain="math", skill_id="compare_amount", level=1,
            total_attempts=4, last_practiced=overdue_iso,
        ),
        MasteryRecord(
            child_id="c1", domain="math", skill_id="count_1_5", level=1,
            total_attempts=4, last_practiced=fresh_iso,
        ),
    ]
    selected = PlannerAgent().select_today_math_skills("M0", mastery, count=2, as_of=today)
    assert selected[0] == "compare_amount"

    # Due vocabulary words are included first while keeping an i+1 new word slot
    word_sel = select_i_plus_one_words(
        {"apple", "banana", "milk", "cat", "dog", "duck"},
        stage="E0",
        count=4,
        seed=7,
        due_word_ids=["duck", "milk"],
    )
    assert word_sel.review_word_ids[:2] == ["duck", "milk"]
    assert len(word_sel.new_word_ids) == 1
    assert word_sel.new_word_ids[0] not in {"apple", "banana", "milk", "cat", "dog", "duck"}

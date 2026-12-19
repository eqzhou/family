"""Eye-care gates, zero-filled growth history, printable answers and E3 vocabulary."""

from datetime import timedelta
from pathlib import Path

import pytest
from auth_api_support import accounts, add_child
from early_learning.curriculum.catalog import CORE_VOCAB, VOCAB_BY_ID
from early_learning.english_engine.vocabulary import select_i_plus_one_words
from qinzi_hub.domain.models import ParentReport
from qinzi_hub.repository.sqlite_conn import open_sqlite_connection
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.time_utils import app_today


def test_default_unlimited_global_heartbeat_and_opt_in_gate(tmp_path: Path) -> None:
    _, alice, bob, _, _, _ = accounts(tmp_path)
    child = add_child(bob)
    profile = bob.get("/api/bootstrap").json()["children"][0]
    assert profile["daily_limit_seconds"] == 0
    path = f"/api/children/{child}/heartbeat"
    for _ in range(4):
        assert bob.post(path, json={"delta_seconds": 300, "source": "storybook"}).status_code == 200
    gate = bob.post(path, json={}).json()["time_gate"]
    assert gate == {
        "locked": False,
        "elapsed_seconds": 1215,
        "effective_limit_seconds": 0,
        "remaining_seconds": 0,
        "message": "自由探索模式（不限时）",
    }
    session = bob.post("/api/sessions/start", json={"child_id": child, "track": "math"}).json()
    assert session["time_gate"]["locked"] is False
    assert (
        bob.put(f"/api/parent/profile/{child}", json={"daily_limit_seconds": 900}).status_code
        == 200
    )
    locked = bob.post("/api/sessions/start", json={"child_id": child})
    assert locked.status_code == 423 and locked.json()["detail"]["locked"] is True
    heartbeat = bob.post(
        f"/api/sessions/{session['session_id']}/heartbeat",
        json={"child_id": child, "delta_seconds": 1},
    )
    assert heartbeat.json()["time_gate"]["locked"] is True
    assert heartbeat.json()["time_gate"]["effective_limit_seconds"] == 900
    assert bob.post(path, json={"delta_seconds": 15}).json()["time_gate"]["locked"] is True
    for invalid in ({"delta_seconds": 0}, {"delta_seconds": 301}, {"source": "x" * 33}):
        assert bob.post(path, json=invalid).status_code == 422
    assert alice.post(path, json={}).status_code == 404
    assert (
        bob.put(f"/api/parent/profile/{child}", json={"daily_limit_seconds": 0}).status_code == 200
    )
    assert (
        bob.post("/api/sessions/start", json={"child_id": child, "track": "math"}).status_code
        == 200
    )


def test_growth_history_zero_fills_and_limits_reports_and_tenants(tmp_path: Path) -> None:
    _, alice, bob, _, member, _ = accounts(tmp_path)
    child = add_child(bob)
    repo = SQLiteLearnerRepository(tmp_path / "api.db")
    today = app_today()
    repo.save_report(
        member["id"],
        ParentReport(
            child_id=child,
            report_date=today.isoformat(),
            summary_headline="今天真棒",
            strengths=[],
            focus_points=[],
            dinner_table_prompts=[],
        ),
    )
    with open_sqlite_connection(tmp_path / "api.db") as conn:
        conn.executemany(
            "INSERT INTO daily_sessions (user_id, child_id, session_date, elapsed_seconds, bonus_seconds, completed_missions) VALUES (?, ?, ?, ?, 0, ?)",
            [
                (member["id"], child, (today - timedelta(days=13)).isoformat(), 90, 2),
                (member["id"], child, (today - timedelta(days=14)).isoformat(), 999, 9),
                (member["id"], child, today.isoformat(), 0, 1),
            ],
        )
    path = f"/api/parent/children/{child}/history"
    data = bob.get(path).json()
    assert data["child_id"] == child and data["days"] == len(data["sessions"]) == 14
    assert data["sessions"][0]["session_date"] == (today - timedelta(days=13)).isoformat()
    assert data["sessions"][-1]["session_date"] == today.isoformat()
    assert data["sessions"][1]["elapsed_seconds"] == 0
    assert data["summary"] == {
        "total_elapsed_seconds": 90,
        "total_completed_missions": 3,
        "active_days": 2,
    }
    assert data["reports"][0]["summary_headline"] == "今天真棒"
    assert len(bob.get(f"{path}?days=1").json()["sessions"]) == 1
    assert len(bob.get(f"{path}?days=90").json()["sessions"]) == 90
    assert alice.get(path).status_code == 404
    for days in (0, 91, "invalid"):
        assert bob.get(f"{path}?days={days}").status_code == 422


@pytest.mark.parametrize(
    "subject,math_count,english_count", [("both", 4, 4), ("math", 6, 0), ("english", 0, 6)]
)
def test_printable_seed_subject_and_answer_key(
    tmp_path: Path, subject: str, math_count: int, english_count: int
) -> None:
    _, alice, bob, _, _, _ = accounts(tmp_path)
    child = add_child(bob)
    path = f"/api/printable/{child}"
    data = bob.get(path, params={"seed": 12, "subject": subject}).json()
    assert data == bob.get(path, params={"seed": 12, "subject": subject}).json()
    assert data["seed"] == 12 and data["subject"] == subject
    assert len(data["math_items"]) == math_count and len(data["english_items"]) == english_count
    assert len(data["answer_key"]) == math_count + english_count
    for section, count in (("math", math_count), ("english", english_count)):
        answers = [a for a in data["answer_key"] if a["section"] == section]
        assert [a["index"] for a in answers] == list(range(1, count + 1))
        assert all(a["answer"] and a["hint_zh"] and a["label"] for a in answers)
    for word, answer in zip(
        data["english_items"],
        [a for a in data["answer_key"] if a["section"] == "english"],
        strict=True,
    ):
        assert answer["answer"] == VOCAB_BY_ID[word["id"]].parent_note_zh
    changed = bob.get(path, params={"seed": 123, "subject": subject}).json()
    assert (changed["math_items"], changed["english_items"]) != (
        data["math_items"],
        data["english_items"],
    )
    assert bob.get(path).json()["seed"] == app_today().toordinal()
    assert alice.get(path).status_code == 404
    for query in ("subject=bad", "seed=-1", "seed=2147483648"):
        assert bob.get(f"{path}?{query}").status_code == 422


def test_e3_words_have_supported_icons_and_are_selectable(tmp_path: Path) -> None:
    assert len(CORE_VOCAB) == len(VOCAB_BY_ID) >= 100
    advanced = [w for w in CORE_VOCAB if w.stage == "E3"]
    assert len(advanced) >= 24
    assert len({w.color_hex for w in advanced}) > 1
    # Fixed set of existing frontend illustration anchors; backend adds no new keys.
    supported = {
        "goat", "lion", "octopus", "zebra", "dino", "strawberry", "watermelon",
        "car", "kite", "umbrella", "van", "igloo", "queen", "rabbit", "bear",
        "cat", "dog", "cup", "hat", "jump", "sleep", "color_pink", "color_brown",
        "star", "star_blue", "fish",
    }
    assert all(w.icon_key in supported and w.phonics_sound and w.parent_note_zh for w in advanced)
    assert all(w.id.replace("_", "").isalpha() and w.id.islower() for w in advanced)
    assert all(
        len(w.cvc_letters) == 3 and "".join(w.cvc_letters) == w.word
        for w in advanced
        if w.cvc_letters
    )
    total = len(CORE_VOCAB)
    selected = select_i_plus_one_words(set(), stage="E3", count=total, seed=1)
    assert {w.id for w in selected.target_words} == set(VOCAB_BY_ID)
    assert not {w.id for w in advanced} & {
        w.id for w in select_i_plus_one_words(set(), stage="E2", count=total).target_words
    }
    _, _, bob, _, _, _ = accounts(tmp_path)
    child = add_child(bob)
    assert len(bob.get(f"/api/vocab/{child}").json()["words"]) == total

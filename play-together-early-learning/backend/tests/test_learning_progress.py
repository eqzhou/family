"""Learning progression, concurrent submissions, and legacy learner records."""

import sqlite3
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch

import pytest
from auth_test_support import TEST_USER_ID, authenticated_client
from auth_test_support import create_seeded_app as create_app
from auth_test_support import learner_repo as SQLiteLearnerRepository
from early_learning.agents.tutor_agents import PlannerAgent
from early_learning.curriculum.catalog import CORE_VOCAB
from early_learning.english_engine.generator import select_i_plus_one_words
from early_learning.orchestrator.session import LearningSessionOrchestrator
from qinzi_hub.domain.models import LearningAttempt, MasteryRecord
from qinzi_hub.gateway.mock_gateway import DeterministicMockAdapter
from qinzi_hub.safety.access_gate import COOKIE_MAX_AGE_SECONDS, FamilyAccessGate


def test_math_track_can_progress_without_side_workshops(tmp_path: Path):
    repo = SQLiteLearnerRepository(tmp_path / "test.db")
    orch = LearningSessionOrchestrator(repo, DeterministicMockAdapter())
    visited = set()
    for _ in range(30):
        mission = orch.start_mission("sister", "math", user_id=TEST_USER_ID)
        visited.add(mission.math_stage)
        if mission.math_stage == "M3":
            break
        for step in mission.steps:
            answer = (
                step.math_problem.expected_answer
                if step.math_problem
                else str(step.buggy_robot.buggy_step_index)
            )
            assert orch.submit_step(
                mission.session_id, step.step_id, answer, user_id=TEST_USER_ID
            ).correct
    assert visited == {"M0", "M1", "M2", "M3"}


@pytest.mark.parametrize("stage", ["E0", "E1", "E2", "E3"])
def test_english_track_tests_new_words_at_the_chosen_stage(tmp_path: Path, stage: str):
    repo = SQLiteLearnerRepository(tmp_path / "test.db")
    repo.update_child_preferences(TEST_USER_ID, "sister", english_stage=stage)
    known = {"red", "cat", "apple"}
    for word in known:
        for _ in range(3):
            repo.record_attempt(
                TEST_USER_ID,
                LearningAttempt(child_id="sister", domain="english", skill_id=word, correct=True),
            )
    session = LearningSessionOrchestrator(repo, DeterministicMockAdapter()).start_mission(
        "sister", "english", user_id=TEST_USER_ID
    )
    activities = [step.english_activity for step in session.steps]
    assert any(act.answer_word_id not in known for act in activities if act.kind == "listen_pick")
    if stage == "E0":
        assert [act.kind for act in activities] == [
            "listen_pick", "listen_pick", "listen_pick", "listen_pick"
        ]
    elif stage == "E1":
        assert [act.kind for act in activities] == [
            "listen_pick", "listen_pick", "listen_pick", "micro_story"
        ]
    else:
        assert [act.kind for act in activities] == [
            "listen_pick", "listen_pick", "cvc_blend", "micro_story"
        ]
    all_e0 = {w.id for w in CORE_VOCAB if w.stage == "E0"}
    review = select_i_plus_one_words(all_e0, stage="E0", count=4)
    assert len(set(review.review_word_ids)) == 4 and not review.new_word_ids

    lab_records = [
        MasteryRecord(child_id="sister", domain="english", skill_id=f"lab{i}", level=3)
        for i in range(30)
    ]
    assert (
        PlannerAgent().compute_stage_upgrades(repo.get_child(TEST_USER_ID, "sister"), lab_records)[
            1
        ]
        == stage
    )


def test_same_submission_is_counted_once_even_during_concurrent_retries(tmp_path: Path):
    repo = SQLiteLearnerRepository(tmp_path / "test.db")
    orch = LearningSessionOrchestrator(repo, DeterministicMockAdapter())
    mission = orch.start_mission("brother", "math", user_id=TEST_USER_ID)
    for step in mission.steps[:-1]:
        orch.submit_step(mission.session_id, step.step_id, "done", user_id=TEST_USER_ID)
    last = mission.steps[-1].step_id
    with patch.object(repo, "save_report", side_effect=RuntimeError("temporary write failure")):
        with pytest.raises(RuntimeError):
            orch.submit_step(mission.session_id, last, "done", user_id=TEST_USER_ID)
    assert repo.get_session_stats(TEST_USER_ID, "brother").completed_missions == 0
    with ThreadPoolExecutor(8) as pool:
        results = list(
            pool.map(
                lambda _: orch.submit_step(mission.session_id, last, "done", user_id=TEST_USER_ID),
                range(12),
            )
        )
    assert all(r == results[0] for r in results)
    assert results[0].session_completed and results[0].parent_report
    assert repo.get_session_stats(TEST_USER_ID, "brother").completed_missions == 1
    assert sum(m.total_attempts for m in repo.list_mastery(TEST_USER_ID, "brother")) == len(
        mission.steps
    )

    math = orch.start_mission("sister", "math", user_id=TEST_USER_ID)
    step = math.steps[0]
    wrong = orch.submit_step(math.session_id, step.step_id, "99", 3, user_id=TEST_USER_ID)
    assert not wrong.step_completed
    assert orch.submit_step(math.session_id, step.step_id, "99", 3, user_id=TEST_USER_ID) == wrong
    right = orch.submit_step(
        math.session_id, step.step_id, step.math_problem.expected_answer, 4, user_id=TEST_USER_ID
    )
    assert right.updated_mastery.total_attempts == 2 and right.updated_mastery.streak == 0


def test_concurrent_practice_and_old_schema(tmp_path: Path):
    db = tmp_path / "old.db"
    SQLiteLearnerRepository(db)
    with sqlite3.connect(db) as conn:
        conn.execute("ALTER TABLE mastery DROP COLUMN listen_count")
        conn.execute("""INSERT INTO mastery(user_id,child_id,domain,skill_id,level,total_attempts,correct_attempts)
                        VALUES ('usr_000000000001','sister','english','cat',1,3,3)""")
    repo = SQLiteLearnerRepository(db)
    old = repo.list_mastery(TEST_USER_ID, "sister")[0]
    assert (old.level, old.total_attempts, old.listen_count) == (1, 3, 0)
    attempt = LearningAttempt(child_id="sister", domain="english", skill_id="cat", correct=True)
    with ThreadPoolExecutor(8) as pool:
        list(pool.map(lambda _: repo.record_attempt(TEST_USER_ID, attempt), range(24)))
        list(pool.map(lambda _: repo.record_word_listen(TEST_USER_ID, "sister", "cat"), range(12)))
    saved = repo.list_mastery(TEST_USER_ID, "sister")[0]
    assert (saved.total_attempts, saved.correct_attempts, saved.listen_count) == (27, 27, 12)


def test_heartbeat_is_scoped_to_the_session_owner(tmp_path: Path):
    app = create_app(
        db_path=tmp_path / "hb.db", gateway=DeterministicMockAdapter(), access_passcode=""
    )
    with authenticated_client(app) as client:
        result = client.post("/api/sessions/start", json={"child_id": "sister", "track": "math"})
        sid = result.json()["session_id"]
        for session_id, child in ((sid, "brother"), ("expired", "sister")):
            response = client.post(
                f"/api/sessions/{session_id}/heartbeat", json={"child_id": child}
            )
            assert response.status_code == 404
        gates = client.get("/api/bootstrap").json()["time_gates"]
        assert all(g["elapsed_seconds"] == 0 for g in gates.values())
        gate = client.post(f"/api/sessions/{sid}/heartbeat", json={"child_id": "sister"}).json()[
            "time_gate"
        ]
        assert gate["elapsed_seconds"] == 15 and not gate["locked"]


def test_family_access_expiry_and_unicode():
    gate = FamilyAccessGate("家庭口令")
    assert gate.verify_passcode("家庭口令", "local")
    with patch("time.time", return_value=1700000000):
        token = gate.expected_cookie_token()
        assert gate.is_cookie_valid(token)
    with patch("time.time", return_value=1700000000 + COOKIE_MAX_AGE_SECONDS):
        assert not gate.is_cookie_valid(token)


def test_robot_error_positions_and_arithmetic():
    from early_learning.math_engine.generator import (
        build_buggy_robot_case,
        build_problem,
        grade_math,
    )

    for skill in ("flash_subitize", "make_ten_add"):
        positions = set()
        for seed in range(50):
            case = build_buggy_robot_case(skill, seed)
            positions.add(case.buggy_step_index)
            left, _, right, *_ = case.question_expr.split()
            assert int(left) + int(right) == int(case.true_answer)
            assert case.robot_wrong_answer != case.true_answer
            assert all("（?）" not in step.math_expr for step in case.steps)
            if skill == "make_ten_add":
                errors = []
                for step in case.steps:
                    a, op, b, _, result = step.math_expr.split()
                    actual = int(a) + int(b) if op == "+" else int(a) - int(b)
                    if actual != int(result):
                        errors.append(step.step_index)
                assert errors == [case.buggy_step_index]
        assert positions == {0, 1, 2}
    current = build_problem("count_1_5", seed=3)
    assert not grade_math(current, "²").correct
    assert not grade_math(current, "9" * 5000).correct
    with pytest.raises(ValueError, match="Unknown math skill"):
        build_problem("missing_skill")


def test_full_length_audio_uses_distinct_cache_entries(tmp_path: Path):
    class EchoAudio(DeterministicMockAdapter):
        def speak(self, text, **kwargs):
            return text.encode()

    with authenticated_client(
        create_app(db_path=tmp_path / "tts.db", gateway=EchoAudio(), access_passcode="")
    ) as client:
        for suffix in ("first ending", "second ending"):
            phrase = "word " * 150 + suffix
            response = client.post("/api/speech/tts", json={"text": phrase})
            assert response.status_code == 200 and response.content == phrase.encode()


def test_director_cards_are_independently_importable():
    # A fresh interpreter is required. Pytest's other imports can mask this cycle.
    subprocess.run(
        [
            sys.executable,
            "-c",
            "from early_learning.english_engine.director_cards import build_director_cards; "
            "from early_learning.english_engine.generator import build_director_cards as legacy; "
            "assert legacy is build_director_cards",
        ],
        check=True,
    )

"""Check what a child actually tried, including when a session resumes."""

from pathlib import Path

import pytest
from auth_test_support import TEST_USER_ID, learner_repo
from early_learning.orchestrator.session import LearningSessionOrchestrator
from qinzi_hub.gateway.mock_gateway import DeterministicMockAdapter
from qinzi_hub.repository.progress_store import ProgressRepository
from qinzi_hub.repository.stars_store import StarsRepository


@pytest.fixture
def stores(tmp_path: Path):
    db = tmp_path / "practice.db"
    return learner_repo(db), ProgressRepository(db), StarsRepository(db)


def restart(stores):
    repo, progress, stars = stores
    return LearningSessionOrchestrator(
        repo, DeterministicMockAdapter(), progress_store=progress, stars_store=stars
    )


@pytest.mark.parametrize("played", [0, 1, 3])
def test_director_skips_are_neutral_across_restarts(stores, played):
    repo, progress, stars = stores
    user = TEST_USER_ID
    service = restart(stores)
    session = service.start_mission("brother", "english", user_id=user)
    for i, step in enumerate(session.steps):
        service = restart(stores)
        resumed = service.start_mission("brother", "english", user_id=user)
        assert resumed.current_step_idx == i
        skip = i < len(session.steps) - played
        result = service.submit_step(
            session.session_id, step.step_id, "retry" if skip else "done", user_id=user
        )
        if skip:
            assert result.step_completed and not result.correct
            assert result.updated_mastery is None and result.stars_earned == 0
    assert result.session_completed
    assert sum(m.total_attempts for m in repo.list_mastery(user, "brother")) == played
    assert repo.get_session_stats(user, "brother").completed_missions == int(played == 3)
    assert stars.get_summary(user, "brother").available_stars == played + (2 if played == 3 else 0)
    assert bool(repo.get_latest_report(user, "brother")) == bool(played)
    if played < 3:
        state = progress.get_child_resume_bundle(user, "brother").by_studio["english"]
        assert f"已玩 {played}/3" in state.subtitle_zh
        duplicate = restart(stores).submit_step(
            session.session_id, session.steps[0].step_id, "done", user_id=user
        )
        assert not duplicate.correct and duplicate.stars_earned == 0


def test_guided_step_keeps_attempts_and_never_turns_into_a_correct_answer(stores):
    repo, _, stars = stores
    user = TEST_USER_ID
    for i in range(3):
        service = restart(stores)
        session = service.start_mission("sister", "english", user_id=user)
        step = session.steps[0]
        assert step.attempt_count == i
        result = service.submit_step(session.session_id, step.step_id, "?", i + 1, user_id=user)
        assert result.step_completed == (i == 2)
        assert not result.correct
    assert result.spoken_english_replay == step.english_activity.answer_word_id
    assert "跟着读" in result.coach_feedback_zh
    service = restart(stores)
    resumed = service.start_mission("sister", "english", user_id=user)
    assert resumed.current_step_idx == 1 and resumed.steps[0].outcome == "guided"
    duplicate = service.submit_step(session.session_id, step.step_id, "?", 3, user_id=user)
    assert not duplicate.correct and not duplicate.stars_earned
    assert stars.get_summary(user, "sister").available_stars == 0
    assert sum(m.total_attempts for m in repo.list_mastery(user, "sister")) == 3


@pytest.mark.parametrize("track", ["math", "mixed"])
def test_m0_has_picture_math_before_arithmetic_audits(stores, track):
    repo, _, _ = stores
    repo.update_child_preferences(TEST_USER_ID, "sister", math_stage="M0")
    session = restart(stores).start_mission("sister", track, user_id=TEST_USER_ID)
    assert all(s.kind != "buggy_robot" for s in session.steps)
    problems = [s.math_problem for s in session.steps if s.math_problem]
    assert len(problems) == (4 if track == "math" else 3)
    assert all(p.stage == "M0" for p in problems)


def test_late_replay_cannot_reopen_a_group_or_overwrite_another_studio(stores):
    repo, progress, stars = stores
    service = restart(stores)
    user = TEST_USER_ID
    session = service.start_mission("brother", "math", user_id=user)
    for step in session.steps:
        service.submit_step(session.session_id, step.step_id, "done", user_id=user)
    service.start_mission("brother", "english", user_id=user)
    retry = service.submit_step(session.session_id, session.steps[0].step_id, "done", user_id=user)
    assert retry.session_completed and retry.stars_earned == 0
    assert progress.load_mission_by_id(user, session.session_id)[3] is True
    assert progress.get_child_resume_bundle(user, "brother").by_studio["math"].cursor["completed"]
    assert stars.get_summary(user, "brother").available_stars == 5
    assert repo.get_session_stats(user, "brother").completed_missions == 1


def test_switch_to_beginner_stage_does_not_resume_advanced_activity(stores):
    repo, _, _ = stores
    user = TEST_USER_ID
    service = restart(stores)
    repo.update_child_preferences(user, "sister", math_stage="M2")
    advanced = service.start_mission("sister", "math", user_id=user)
    repo.update_child_preferences(user, "sister", math_stage="M0")
    beginner = service.start_mission("sister", "math", user_id=user)
    assert beginner.session_id != advanced.session_id
    assert all(s.math_problem.stage == "M0" for s in beginner.steps)


def test_guided_participation_bonus_is_separate_from_correct_answers(stores):
    repo, progress, stars = stores
    user = TEST_USER_ID
    service = restart(stores)
    repo.update_child_preferences(user, "sister", english_stage="E0")
    session = service.start_mission("sister", "english", user_id=user)
    for step in session.steps:
        for attempt in range(1, 4):
            answer = next(
                option.id for option in step.english_activity.options
                if option.id != step.english_activity.answer_word_id
            )
            result = service.submit_step(session.session_id, step.step_id, answer, attempt, user_id=user)
            assert not result.correct
    assert result.session_completed and result.stars_earned == 2
    assert stars.get_summary(user, "sister").available_stars == 2
    assert not any(m.correct_attempts for m in repo.list_mastery(user, "sister"))
    assert "4 题提供了示范" in result.parent_report.summary_headline
    assert "示范 4 题" in progress.get_child_resume_bundle(user, "sister").by_studio["english"].subtitle_zh


def test_cleared_unfinished_mission_cannot_be_restored_after_restart(stores):
    _, progress, _ = stores
    user = TEST_USER_ID
    service = restart(stores)
    discarded = service.start_mission("brother", "math", user_id=user)
    service.start_mission("brother", "math", user_id=user, resume=False)
    assert progress.load_mission_by_id(user, discarded.session_id)[3] is True
    with pytest.raises(KeyError):
        restart(stores).submit_step(
            discarded.session_id, discarded.steps[0].step_id, "done", user_id=user
        )
    assert progress.load_mission_by_id(user, discarded.session_id)[3] is True

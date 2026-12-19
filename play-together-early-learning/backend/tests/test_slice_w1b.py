"""Regression tests for Slice W1B: English micro_story/CVC, Vocab Wall SR, math spoilers, routing."""

from __future__ import annotations

from datetime import date, timedelta
from pathlib import Path

import pytest
from auth_test_support import TEST_USER_ID, authenticated_client
from auth_test_support import create_seeded_app as create_app
from auth_test_support import learner_repo as SQLiteLearnerRepository
from early_learning.curriculum.catalog import VOCAB_BY_ID
from early_learning.english_engine.generator import (
    WordSelection,
    build_english_activity,
    to_vocab_dto,
)
from early_learning.math_engine.generator import build_problem
from early_learning.orchestrator.insights import build_child_review_queue
from early_learning.orchestrator.session import LearningSessionOrchestrator
from qinzi_hub.domain.models import LearningAttempt, MasteryRecord
from qinzi_hub.gateway.mock_gateway import DeterministicMockAdapter
from qinzi_hub.time_utils import app_today


def test_listen_pick_avoids_consecutive_identical_option_sets() -> None:
    words = WordSelection(
        target_words=[to_vocab_dto(VOCAB_BY_ID[k]) for k in ("cat", "dog", "bird")],
        review_word_ids=["cat", "dog"],
        new_word_ids=["bird"],
    )
    first = build_english_activity("listen_pick", words, focus_index=0, seed=10, stage="E2")
    prev_ids = [opt.id for opt in first.options]
    assert len({opt.icon_key for opt in first.options}) == 3

    for idx in range(1, 6):
        nxt = build_english_activity(
            "listen_pick",
            words,
            focus_index=idx,
            seed=10 + idx,
            stage="E2",
            avoid_option_ids=prev_ids,
        )
        assert len({opt.icon_key for opt in nxt.options}) == 3
        assert frozenset(opt.id for opt in nxt.options) != frozenset(prev_ids)
        prev_ids = [opt.id for opt in nxt.options]


def test_cvc_blend_builds_valid_missing_letter_choices_and_advances_word_mastery(
    tmp_path: Path,
) -> None:
    words = WordSelection(
        target_words=[to_vocab_dto(VOCAB_BY_ID[k]) for k in ("cat", "dog", "sun", "pig")],
        review_word_ids=["cat", "dog"],
        new_word_ids=["sun", "pig"],
    )
    for seed in range(20):
        act = build_english_activity("cvc_blend", words, seed=seed, stage="E2")
        assert act.cvc_target is not None
        assert act.cvc_missing_index in (0, 1)
        assert len(act.cvc_choices) == 3
        assert len(set(act.cvc_choices)) == 3
        expected_ch = act.cvc_target.cvc_letters[act.cvc_missing_index].lower()
        assert expected_ch in act.cvc_choices
        if act.cvc_missing_index == 0 and expected_ch in ("c", "k"):
            assert not ({"c", "k"}.issubset(set(act.cvc_choices)))

    # End-to-end grading records mastery for both cvc_word_family AND underlying word_id.
    repo = SQLiteLearnerRepository(tmp_path / "cvc.db")
    repo.update_child_preferences(TEST_USER_ID, "sister", english_stage="E2")
    orch = LearningSessionOrchestrator(repo, DeterministicMockAdapter())
    session = orch.start_mission("sister", "english", user_id=TEST_USER_ID)
    assert [s.english_activity.kind for s in session.steps] == [
        "listen_pick",
        "listen_pick",
        "cvc_blend",
        "micro_story",
    ]
    cvc_step = session.steps[2]
    target_word_id = cvc_step.english_activity.answer_word_id
    wrong_res = orch.submit_step(
        session.session_id, cvc_step.step_id, "zzz", attempt_number=1, user_id=TEST_USER_ID
    )
    assert wrong_res.correct is False
    assert wrong_res.updated_mastery is not None
    assert wrong_res.updated_mastery.skill_id == "cvc_word_family"

    right_res = orch.submit_step(
        session.session_id,
        cvc_step.step_id,
        target_word_id,
        attempt_number=2,
        user_id=TEST_USER_ID,
    )
    assert right_res.correct is True
    mastery_map = {m.skill_id: m for m in repo.list_mastery(TEST_USER_ID, "sister", domain="english")}
    assert "cvc_word_family" in mastery_map
    assert target_word_id in mastery_map
    assert mastery_map[target_word_id].total_attempts == 2
    assert mastery_map[target_word_id].correct_attempts == 1


def test_vocab_wall_exposes_review_metadata_and_lab_attempt_numbers(tmp_path: Path) -> None:
    app = create_app(
        db_path=tmp_path / "vocab.db",
        gateway=DeterministicMockAdapter(),
        access_passcode="",
    )
    with authenticated_client(app) as client:
        # Two wrong quiz picks trigger needs_review=True & due_for_review=True.
        assert (
            client.post(
                "/api/english/sister/lab/record",
                json={"skill_id": "apple", "correct": False, "attempt_number": 1},
            ).status_code
            == 200
        )
        miss2 = client.post(
            "/api/english/sister/lab/record",
            json={"skill_id": "apple", "correct": False, "attempt_number": 2},
        ).json()["mastery"]
        assert miss2["wrong_streak"] == 2 and miss2["needs_review"] is True

        # Non-first-try correct pick clears needs_review without inflating streak.
        retry_ok = client.post(
            "/api/english/sister/lab/record",
            json={"skill_id": "cat", "correct": True, "attempt_number": 2},
        ).json()["mastery"]
        assert retry_ok["streak"] == 0 and retry_ok["level"] == 0

        # Single first-try correct pick advances streak to 1 (still level 0 until 3 in a row).
        first_ok = client.post(
            "/api/english/sister/lab/record",
            json={"skill_id": "dog", "correct": True, "attempt_number": 1},
        ).json()["mastery"]
        assert first_ok["streak"] == 1 and first_ok["level"] == 0

        words = {w["id"]: w for w in client.get("/api/vocab/sister").json()["words"]}
        apple = words["apple"]
        assert apple["needs_review"] is True
        assert apple["wrong_streak"] == 2
        assert apple["due_for_review"] is True
        assert apple["next_review_date"] == app_today().isoformat()

        dog = words["dog"]
        assert dog["streak"] == 1
        assert dog["mastery_level"] == 0
        assert dog["needs_review"] is False
        assert dog["next_review_date"] == (app_today() + timedelta(days=1)).isoformat()


def test_compare_diff_d2_range_shop_exclusion_and_uniform_fair_share() -> None:
    seen_tops: set[int] = set()
    for seed in range(40):
        prob = build_problem("compare_diff", difficulty=2, seed=seed)
        top = prob.visual_spec.left_count
        diff = int(prob.expected_answer)
        assert 11 <= top <= 18
        assert 2 <= diff <= 6
        assert top - diff == prob.visual_spec.right_count
        seen_tops.add(top)
    assert any(t > 12 for t in seen_tops)

    for excluded in ("3", "4", "5"):
        cmp_prob = build_problem("compare_diff", difficulty=2, exclude_answer=excluded)
        assert cmp_prob.expected_answer != excluded
        shop_prob = build_problem("mini_shop_coins", difficulty=2, exclude_answer=excluded)
        assert shop_prob.expected_answer != excluded

    for seed in range(20):
        fs = build_problem("fair_share", seed=seed)
        total = int(fs.expected_answer) * 2
        assert fs.visual_spec.primary_count == total
        assert fs.visual_spec.secondary_count == 0
        assert fs.visual_spec.secondary_icon_key == fs.visual_spec.icon_key


@pytest.mark.parametrize(
    ("domain", "skill_id", "expected_studio", "expected_tab"),
    [
        ("math", "ordinal_queue", "spatial_time", "ordinal"),
        ("math", "symmetry_mirror", "spatial_time", "symmetry"),
        ("math", "clock_time", "spatial_time", "clock"),
        ("math", "hundred_skip", "spatial_time", "hundred"),
        ("math", "toddler_feed", "toddler_play", "feed"),
        ("math", "toddler_sort", "toddler_play", "sort"),
        ("math", "toddler_size", "toddler_play", "size"),
        ("math", "toddler_shape", "toddler_play", "shape"),
        ("math", "flash_subitize", "math_lab", "flash"),
        ("math", "count_1_5", "math", None),
        ("english", "phonemic_rhyme", "phonics_lab", "ear"),
        ("english", "phonics_letters", "phonics_lab", "letters"),
        ("english", "cvc_word_family", "phonics_lab", "family"),
        ("english", "sight_words_build", "phonics_lab", "sight"),
        ("english", "apple", "vocab_wall", "quiz"),
    ],
)
def test_spaced_repetition_queue_routes_all_expanded_skills(
    domain: str, skill_id: str, expected_studio: str, expected_tab: str | None
) -> None:
    today = date(2026, 12, 19)
    rec = MasteryRecord(
        child_id="c1",
        domain=domain,  # type: ignore[arg-type]
        skill_id=skill_id,
        level=1,
        wrong_streak=2,
        needs_review=True,
        total_attempts=2,
        last_practiced="2026-12-19T09:00:00+08:00",
    )
    queue = build_child_review_queue("c1", [rec], as_of=today)
    items = queue.math_due if domain == "math" else queue.english_due
    assert len(items) == 1
    assert items[0].skill_id == skill_id
    assert items[0].target_studio == expected_studio
    assert items[0].target_tab == expected_tab
    # Confirm math lab attempt_number contract works cleanly in repo.
    _ = LearningAttempt(child_id="c1", domain="math", skill_id="clock_time", correct=False, attempt_number=2)

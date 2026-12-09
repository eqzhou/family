import pytest
from early_learning.curriculum.catalog import MATH_SKILLS_BY_STAGE
from early_learning.english_engine.generator import (
    build_director_cards,
    build_english_activity,
    select_i_plus_one_words,
)
from early_learning.math_engine.generator import (
    build_buggy_robot_case,
    build_problem,
    grade_math,
)


@pytest.mark.parametrize(
    "stage,skill_id",
    [
        (stage, skill_id)
        for stage, skills in [
            ("M0", ["count_1_5", "subitize_5", "flash_subitize", "compare_amount", "pattern_ab"]),
            ("M1", ["count_6_10", "bonds_5", "bonds_10", "plate_split", "compare_diff", "add_sub_10"]),
            (
                "M2",
                [
                    "place_value_20",
                    "number_line_hop",
                    "make_ten_add",
                    "break_ten_sub",
                    "mini_shop_coins",
                    "balance_logic",
                ],
            ),
            ("M3", ["word_problem_1step", "reverse_story", "fair_share"]),
        ]
        for skill_id in skills
    ],
)
def test_every_math_skill_produces_exact_visual_counts_and_grades_cleanly(
    stage: str, skill_id: str
) -> None:
    assert skill_id in MATH_SKILLS_BY_STAGE[stage]
    problem = build_problem(skill_id=skill_id, difficulty=1, seed=42)

    # Verify visual counts match arithmetic truth
    spec = problem.visual_spec
    if spec.kind == "ten_frame" and skill_id in ("count_1_5", "subitize_5", "count_6_10"):
        assert str(spec.primary_count) == problem.expected_answer
    if spec.kind == "ten_frame" and skill_id == "make_ten_add":
        assert str(spec.primary_count + spec.secondary_count) == problem.expected_answer
    if spec.kind == "number_bond":
        assert spec.part_a + spec.part_b == spec.whole

    assert len(problem.socratic_hints) == 3
    # Hints 1 and 2 must never leak expected_answer directly
    for early_hint in problem.socratic_hints[:2]:
        assert f" {problem.expected_answer} " not in f" {early_hint} "

    right = grade_math(problem, problem.expected_answer)
    assert right.correct

    wrong_val = "99" if problem.expected_answer != "99" else "0"
    wrong = grade_math(problem, wrong_val)
    assert not wrong.correct
    assert wrong.misconception_tag != ""


def test_buggy_robot_audit_has_valid_error_step_and_explanation() -> None:
    buggy = build_buggy_robot_case(skill_id="make_ten_add", seed=7)
    assert 0 <= buggy.buggy_step_index < len(buggy.steps)
    assert buggy.robot_wrong_answer != buggy.true_answer


def test_english_i_plus_one_handles_zero_known_words_cold_start_and_ratio() -> None:
    # Cold start: 0 known words -> must not crash or divide by zero
    cold = select_i_plus_one_words(known_word_ids=set(), stage="E0", count=4)
    assert len(cold.target_words) == 4
    assert len(cold.new_word_ids) >= 1

    # Warm start: 8 known words -> ~80% review + ~20% new
    known = {"red", "blue", "yellow", "green", "cat", "dog", "apple", "one"}
    warm = select_i_plus_one_words(known_word_ids=known, stage="E0", count=5)
    assert len(warm.target_words) == 5
    review_in_selection = [w.id for w in warm.target_words if w.id in known]
    new_in_selection = [w.id for w in warm.target_words if w.id not in known]
    assert len(review_in_selection) == 4
    assert len(new_in_selection) == 1

    activity = build_english_activity("listen_pick", warm, child_name="姐姐", seed=11)
    assert activity.answer_word_id in {w.id for w in activity.options}
    # Child-facing prompt must not contain Chinese translation spoiler
    assert all("\u4e00" > ch or ch > "\u9fff" for ch in activity.spoken_english)


def test_brother_director_cards_generate_zero_screen_living_room_missions() -> None:
    cards = build_director_cards(
        known_word_ids=set(), math_stage="M0", interests=["挖掘机"], seed=3
    )
    assert len(cards) == 3
    domains = {c.domain for c in cards}
    assert "english" in domains and "math" in domains
    assert all(c.parent_script_zh for c in cards)

    # Verify the expanded 18-card math deck rotates across diverse seeds
    seen_titles: set[str] = set()
    for seed in range(1, 15):
        m_cards = build_director_cards(
            known_word_ids=set(), math_stage="M0", interests=["小恐龙"], track="math", seed=seed
        )
        assert len(m_cards) == 3
        assert all(c.domain == "math" for c in m_cards)
        seen_titles.update(c.title_zh.split("：", 1)[-1] for c in m_cards)
    assert len(seen_titles) >= 10

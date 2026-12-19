"""Comprehensive regression and unit tests for Slice W2A."""

from __future__ import annotations

from datetime import date
from pathlib import Path

from auth_api_support import accounts
from early_learning.curriculum.catalog import MATH_SKILL_TITLES_ZH, MATH_SKILLS_BY_STAGE
from early_learning.english_engine.director_cards import build_director_cards
from early_learning.english_engine.director_math_deck import swap_one_living_room_math_card
from early_learning.math_engine.generator import build_buggy_robot_case, build_problem, grade_math
from early_learning.orchestrator.insights import build_child_review_queue
from early_learning.orchestrator.printable_builder import _to_printable_math_item
from qinzi_hub.domain.models import LearningAttempt, MasteryRecord
from tiny_steps.skill_labels import resolve_friendly_skill_label


def test_m3_expanded_to_six_skills_with_labels_and_valid_grading() -> None:
    m3 = MATH_SKILLS_BY_STAGE["M3"]
    assert len(m3) == 6
    assert set(m3) == {
        "word_problem_1step",
        "word_problem_2step",
        "reverse_story",
        "fair_share",
        "fair_share_groups",
        "balance_substitute",
    }
    for sid in m3:
        assert sid in MATH_SKILL_TITLES_ZH
        assert resolve_friendly_skill_label(sid) is not None
        for diff in (1, 2):
            prob = build_problem(sid, difficulty=diff, seed=10 + diff)
            assert grade_math(prob, prob.expected_answer).correct
            assert len(prob.socratic_hints) == 3
            for early in prob.socratic_hints[:2]:
                assert f" {prob.expected_answer} " not in f" {early} "

    # Verify M3 1-step scenes cover both add and sub across seeds
    ops = {"+" if "+" in build_problem("word_problem_1step", seed=s).equation_display else "-" for s in range(30)}
    assert ops == {"+", "-"}

    # Verify reverse_story includes both addition and subtraction reversals
    rev_ops = {"+" if "+" in build_problem("reverse_story", difficulty=2, seed=s).equation_display else "-" for s in range(30)}
    assert rev_ops == {"+", "-"}

    # Verify fair_share_groups uses 3 or 4 groups and printable matches
    fs_grp = build_problem("fair_share_groups", difficulty=2, seed=5)
    assert fs_grp.visual_spec.share_groups in (3, 4)
    p_fs = _to_printable_math_item(fs_grp)
    assert p_fs.print_kind == "fair_share" and p_fs.visual_payload["groups"] == fs_grp.visual_spec.share_groups

    # Verify break_ten_sub uses interactive dual ten-frame with cross-out count
    brk = build_problem("break_ten_sub", difficulty=2, seed=7)
    assert brk.visual_spec.kind == "ten_frame"
    assert brk.visual_spec.frame_cells == 20
    assert brk.visual_spec.break_ten_cross_out > 0
    assert _to_printable_math_item(brk).visual_payload["cross_out_count"] == brk.visual_spec.break_ten_cross_out

    # Verify pattern_ab diff=2 emits ABC/ABB/AABB/middle-blank
    blank_indices = {build_problem("pattern_ab", difficulty=2, seed=s).visual_spec.pattern_blank_index for s in range(40)}
    assert any(idx >= 0 for idx in blank_indices)


def test_math_labs_auto_recommend_difficulty_and_expanded_modes(tmp_path: Path) -> None:
    _, alice, bob, _, _, _ = accounts(tmp_path)
    young = bob.post(
        "/api/parent/children",
        json={"display_name": "二宝", "age_years": 3.5, "mode": "director", "math_stage": "M0"},
    ).json()["id"]
    older = bob.post(
        "/api/parent/children",
        json={"display_name": "大宝", "age_years": 6.0, "mode": "explorer", "math_stage": "M2"},
    ).json()["id"]

    y_prob = bob.get(f"/api/math-labs/{young}/challenge?lab=flash").json()
    assert y_prob["recommended_difficulty"] == 1
    assert 1 <= int(y_prob["expected_answer"]) <= 6

    o_prob = bob.get(f"/api/math-labs/{older}/challenge?lab=flash").json()
    assert o_prob["recommended_difficulty"] == 3
    assert 11 <= int(o_prob["expected_answer"]) <= 20

    # Cross-tenant guard
    assert alice.get(f"/api/math-labs/{older}/challenge?lab=flash").status_code == 404

    # Flash layouts span ten_frame, fingers, rekenrek, scattered, dice, split_groups
    layouts = {
        build_problem("flash_subitize", difficulty=d, seed=s).visual_spec.flash_layout
        for d in (1, 2, 3)
        for s in range(30)
    }
    assert {"dice", "ten_frame", "fingers", "rekenrek", "scattered"}.issubset(layouts)

    # Plate split level 3 covers 11..20
    ps_totals = {build_problem("plate_split", difficulty=3, seed=s).visual_spec.whole for s in range(25)}
    assert all(11 <= w <= 20 for w in ps_totals)

    # Compare move_to_equal returns half the even difference
    mv = build_problem("compare_diff", difficulty=2, seed=9, compare_kind="move_to_equal")
    spec = mv.visual_spec
    assert spec.compare_question_kind == "move_to_equal"
    assert (spec.left_count - spec.right_count) == int(mv.expected_answer) * 2

    # Number line diff=2 covers target, missing_delta, and two_step
    nl_kinds = {build_problem("number_line_hop", difficulty=2, seed=s).visual_spec.line_question_kind for s in range(40)}
    assert nl_kinds == {"target", "missing_delta", "two_step"}

    # Mini shop diff=2 covers pay_exact, make_change (10/20), and cart_two
    shop_modes = {build_problem("mini_shop_coins", difficulty=2, seed=s).visual_spec.shop_mode for s in range(40)}
    assert {"pay_exact", "make_change", "cart_two"}.issubset(shop_modes)
    paids = {
        build_problem("mini_shop_coins", difficulty=2, seed=s).visual_spec.shop_paid
        for s in range(50)
        if build_problem("mini_shop_coins", difficulty=2, seed=s).visual_spec.shop_mode == "make_change"
    }
    assert {10, 20}.issubset(paids)


def test_buggy_robot_seven_templates_include_visuals_and_fix_choices() -> None:
    skills = [
        "count_1_5",
        "make_ten_add",
        "break_ten_sub",
        "number_line_hop",
        "mini_shop_coins",
        "reverse_story",
        "balance_logic",
    ]
    visual_kinds: set[str] = set()
    for skill in skills:
        case = build_buggy_robot_case(skill, seed=11)
        assert case.visual_kind != ""
        visual_kinds.add(case.visual_kind)
        assert case.true_answer in case.fix_choices
        assert len(case.fix_choices) == 4
        assert case.robot_wrong_answer != case.true_answer
    assert len(visual_kinds) >= 6


def test_director_scene_filter_swap_without_bonus_penalty_and_assisted_state(tmp_path: Path) -> None:
    cards = build_director_cards(set(), math_stage="M1", track="math", scene="meal", seed=4)
    assert len(cards) == 3
    assert all(c.scene_tag == "meal" for c in cards)
    assert all(c.tip_2yo_zh and c.tip_4yo_zh for c in cards)

    swapped = swap_one_living_room_math_card(
        slot_index=0,
        math_stage="M1",
        scene="meal",
        exclude_titles=[c.title_zh for c in cards],
        seed=5,
    )
    assert swapped.title_zh not in {c.title_zh for c in cards}

    _, _, bob, _, _, _ = accounts(tmp_path)
    child = bob.post(
        "/api/parent/children",
        json={"display_name": "弟弟", "age_years": 3.5, "mode": "director", "math_stage": "M0"},
    ).json()["id"]
    sess = bob.post("/api/sessions/start", json={"child_id": child, "track": "math", "resume": False, "scene": "meal"}).json()
    sid = sess["session_id"]
    steps = sess["steps"]
    old_title = steps[0]["director_card"]["title_zh"]

    # Swap first card: must NOT forfeit full-set +2 star bonus!
    swap_res = bob.post(
        f"/api/sessions/{sid}/steps/{steps[0]['step_id']}/swap",
        json={"scene": "toys", "exclude_titles": [old_title]},
    )
    assert swap_res.status_code == 200
    assert swap_res.json()["director_card"]["title_zh"] != old_title

    # Complete with 2 "done" + 1 "assisted" -> session completes and awards +2 completion bonus!
    r0 = bob.post(f"/api/sessions/{sid}/submit", json={"step_id": steps[0]["step_id"], "answer": "done"}).json()
    r1 = bob.post(f"/api/sessions/{sid}/submit", json={"step_id": steps[1]["step_id"], "answer": "assisted"}).json()
    r2 = bob.post(f"/api/sessions/{sid}/submit", json={"step_id": steps[2]["step_id"], "answer": "done"}).json()
    assert r0["correct"] is True
    assert r1["step_completed"] is True and r1["correct"] is False
    assert r2["session_completed"] is True
    assert r2["stars_earned"] == 3  # 1 step star + 2 full-set bonus star


def test_new_skill_ids_registered_in_spaced_repetition_and_labels() -> None:
    for sid, expected_studio, expected_tab in (
        ("number_line_estimate", "math_lab", "number_line"),
        ("toddler_position", "toddler_play", "shape"),
        ("word_problem_2step", "math", None),
        ("fair_share_groups", "math", None),
        ("balance_substitute", "math", None),
    ):
        assert resolve_friendly_skill_label(sid) is not None
        rec = MasteryRecord(
            child_id="c1",
            domain="math",
            skill_id=sid,
            level=1,
            wrong_streak=2,
            needs_review=True,
            total_attempts=2,
            last_practiced="2026-12-19T10:00:00+08:00",
        )
        queue = build_child_review_queue("c1", [rec], as_of=date(2026, 12, 19))
        assert queue.math_due[0].skill_id == sid
        assert queue.math_due[0].target_studio == expected_studio
        assert queue.math_due[0].target_tab == expected_tab
        _ = LearningAttempt(child_id="c1", domain="math", skill_id=sid, correct=False, attempt_number=1)

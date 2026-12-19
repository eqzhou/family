"""Public deterministic math engine facade (zero LLM arithmetic)."""

from __future__ import annotations

import random
import uuid
from collections.abc import Sequence

from early_learning.curriculum.catalog import COUNTABLE_ICONS
from early_learning.math_engine.m0_m1 import build_m0_m1_problem
from early_learning.math_engine.m2_m3 import build_m2_m3_problem, create_buggy_robot_case
from early_learning.math_engine.models import BuggyRobotProblem, GradeOutcome, MathProblem
from early_learning.math_engine.number_sense import build_number_sense_problem


def build_problem(
    skill_id: str,
    difficulty: int = 1,
    seed: int | None = None,
    *,
    exclude_answer: str = "",
    exclude_icon: str = "",
    compare_kind: str = "",
    preferred_icons: Sequence[str] | None = None,
) -> MathProblem:
    """Deterministically generate a math problem and exact visual spec."""
    rng = random.Random(seed)
    base_pool = [item for item in COUNTABLE_ICONS if item[0] != exclude_icon] or list(COUNTABLE_ICONS)
    pref_set = {k for k in (preferred_icons or ()) if k}
    pref_pool = [item for item in base_pool if item[0] in pref_set] if pref_set else []
    icon_pool = pref_pool if (pref_pool and rng.random() < 0.7) else base_pool
    icon_key, unit_zh = rng.choice(icon_pool)
    pid = f"math-{skill_id}-{uuid.uuid4().hex[:8]}"

    ns_prob = build_number_sense_problem(
        skill_id,
        pid,
        difficulty,
        rng,
        icon_key,
        unit_zh,
        exclude_answer=exclude_answer,
        compare_kind=compare_kind,
    )
    if ns_prob is not None:
        if exclude_answer and seed is None and ns_prob.expected_answer == exclude_answer:
            for _ in range(5):
                retry_icon, retry_unit = rng.choice(icon_pool)
                retry_prob = build_number_sense_problem(
                    skill_id,
                    f"math-{skill_id}-{uuid.uuid4().hex[:8]}",
                    difficulty,
                    rng,
                    retry_icon,
                    retry_unit,
                    exclude_answer=exclude_answer,
                    compare_kind=compare_kind,
                )
                if retry_prob is not None and retry_prob.expected_answer != exclude_answer:
                    return retry_prob
        return ns_prob

    m0_m1 = build_m0_m1_problem(skill_id, pid, difficulty, rng, icon_key, unit_zh)
    if m0_m1 is not None:
        return m0_m1
    return build_m2_m3_problem(skill_id, pid, rng, icon_key, unit_zh, difficulty=difficulty)


def build_buggy_robot_case(
    skill_id: str = "make_ten_add", seed: int | None = None
) -> BuggyRobotProblem:
    """Create an AI-literacy challenge where Clumsy Robot Bobo makes a deliberate reasoning slip."""
    return create_buggy_robot_case(skill_id=skill_id, seed=seed)


def grade_math(problem: MathProblem, raw_answer: str | int) -> GradeOutcome:
    """Deterministically grade a child's answer and identify common misconceptions."""
    cleaned = str(raw_answer).strip()
    if cleaned == problem.expected_answer:
        return GradeOutcome(
            correct=True,
            normalized_answer=cleaned,
            expected_answer=problem.expected_answer,
            misconception_tag="",
            default_hint_zh="思路清清楚楚，算理全对啦！",
        )

    tag = "counting_or_grouping_slip"
    if len(cleaned) <= 16 and cleaned.isdecimal() and problem.expected_answer.isdecimal():
        diff = abs(int(cleaned) - int(problem.expected_answer))
        if diff == 1:
            tag = "off_by_one_counting"
        elif diff == 10:
            tag = "tens_place_value_slip"

    return GradeOutcome(
        correct=False,
        normalized_answer=cleaned,
        expected_answer=problem.expected_answer,
        misconception_tag=tag,
        default_hint_zh=problem.socratic_hints[0],
    )

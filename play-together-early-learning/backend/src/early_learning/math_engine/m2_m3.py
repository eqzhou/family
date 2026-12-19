"""Stage M2 and M3 deterministic math builders plus Buggy Robot audit facade."""

from __future__ import annotations

import random

from early_learning.curriculum.catalog import MATH_SKILL_TITLES_ZH
from early_learning.math_engine.buggy_robot_templates import build_buggy_case_from_templates
from early_learning.math_engine.m0_m1 import spoilers_for_int
from early_learning.math_engine.m3_skills import build_m3_problem
from early_learning.math_engine.models import BuggyRobotProblem, MathProblem, MathVisualSpec


def build_m2_m3_problem(
    skill_id: str,
    pid: str,
    rng: random.Random,
    icon_key: str,
    unit_zh: str,
    difficulty: int = 1,
) -> MathProblem:
    """Build M2 or M3 math problem consuming difficulty for range progression."""
    title = MATH_SKILL_TITLES_ZH.get(skill_id, skill_id)

    if skill_id == "place_value_20":
        ones = rng.randint(1, 5) if difficulty <= 1 else rng.randint(4, 9)
        ans_int = 10 + ones
        return MathProblem(
            problem_id=pid,
            stage="M2",
            skill_id=skill_id,
            skill_title_zh=title,
            prompt_zh=f"左边装满了一整盒 10 个，右边还有 {ones} {unit_zh}，合起来是多少？",
            equation_display=f"10 + {ones} = ?",
            expected_answer=str(ans_int),
            forbidden_spoiler_tokens=spoilers_for_int(ans_int),
            socratic_hints=[
                "左边满满一盒不用重数，它代表 1 个‘十’哦！",
                f"1 个十和 {ones} 个一合在一起，十位是 1，个位是 {ones}，读作十……？",
                f"1 个十加 {ones} 个一就是 {ans_int}！",
            ],
            visual_spec=MathVisualSpec(
                kind="ten_frame",
                icon_key=icon_key,
                frame_cells=20,
                primary_count=10,
                secondary_count=ones,
            ),
        )

    if skill_id == "make_ten_add":
        a = rng.choice([8, 9]) if difficulty <= 1 else rng.choice([6, 7, 8])
        need = 10 - a
        b = rng.randint(need + 1, 7) if difficulty <= 1 else rng.randint(need + 2, 9)
        ans_int = a + b
        leftover = b - need
        return MathProblem(
            problem_id=pid,
            stage="M2",
            skill_id=skill_id,
            skill_title_zh=title,
            prompt_zh=f"凑十法闯关：{a} {unit_zh}加上 {b} 个，先搬几个过去把左边凑满 10 呢？算出总数吧！",
            equation_display=f"{a} + {b} = ?",
            expected_answer=str(ans_int),
            forbidden_spoiler_tokens=spoilers_for_int(ans_int),
            socratic_hints=[
                f"点一点双十格阵：左边有 {a} 个，还空着 {need} 格才满 10，先从右边借 {need} 个过来吧！",
                f"右边原来的 {b} 个借走了 {need} 个凑成 10，右边还剩 {leftover} 个，10 加 {leftover} 是多少？",
                f"把 {b} 分成 {need} 和 {leftover}，{a}+{need}=10，10+{leftover}={ans_int}！",
            ],
            visual_spec=MathVisualSpec(
                kind="ten_frame",
                icon_key=icon_key,
                secondary_icon_key="star",
                frame_cells=20,
                primary_count=a,
                secondary_count=b,
                interactive_make_ten=True,
            ),
        )

    if skill_id == "break_ten_sub":
        whole = rng.randint(11, 14) if difficulty <= 1 else rng.randint(13, 17)
        ones = whole - 10
        sub = (
            rng.randint(max(ones + 1, 5), 9)
            if difficulty <= 1
            else rng.randint(min(9, ones + 2), 9)
        )
        if sub >= whole:
            sub = whole - 3
        ans_int = whole - sub
        from_ten = 10 - sub
        return MathProblem(
            problem_id=pid,
            stage="M2",
            skill_id=skill_id,
            skill_title_zh=title,
            prompt_zh=f"破十法小挑战：一共有 {whole} {unit_zh}，先从左边满十盒里点掉 {sub} 个，还剩几个？",
            equation_display=f"{whole} - {sub} = ?",
            expected_answer=str(ans_int),
            forbidden_spoiler_tokens=spoilers_for_int(ans_int),
            socratic_hints=[
                f"零散的 {ones} 个不够拿走 {sub} 个怎么办？先点左边整盒 10 个划掉 {sub} 个试试！",
                f"左边满十盒划掉 {sub} 还剩 {from_ten} 个，再合上右边零散的 {ones} 个是多少？",
                f"10 - {sub} = {from_ten}，再加上 {ones}，一共还剩 {ans_int} 个！",
            ],
            visual_spec=MathVisualSpec(
                kind="ten_frame",
                icon_key=icon_key,
                secondary_icon_key="star",
                frame_cells=20,
                primary_count=10,
                secondary_count=ones,
                whole=whole,
                part_a=sub,
                part_b=ans_int,
                break_ten_cross_out=sub,
            ),
        )

    if skill_id == "balance_logic":
        if difficulty <= 1:
            right_known = rng.randint(2, 5)
            missing = rng.randint(2, 5)
        else:
            right_known = rng.randint(5, 9)
            missing = rng.randint(4, 9)
        left_total = right_known + missing
        return MathProblem(
            problem_id=pid,
            stage="M2",
            skill_id=skill_id,
            skill_title_zh=title,
            prompt_zh=f"要让天平两边一样重！左边重 {left_total}，右边已经放了 {right_known}，神秘盒子里代表几？",
            equation_display=f"{left_total} = {right_known} + [?]",
            expected_answer=str(missing),
            forbidden_spoiler_tokens=spoilers_for_int(missing),
            socratic_hints=[
                "天平平平的，说明左边加起来和右边加起来一模一样多哦！",
                f"右边已经有 {right_known} 了，再往上添几个就能追上左边的 {left_total}？",
                f"{right_known} 加上 {missing} 等于 {left_total}，神秘盒子是 {missing}！",
            ],
            visual_spec=MathVisualSpec(
                kind="balance_scale",
                icon_key=icon_key,
                left_total=left_total,
                right_known=right_known,
            ),
        )

    m3_prob = build_m3_problem(skill_id, pid, rng, icon_key, unit_zh, difficulty=difficulty)
    if m3_prob is not None:
        return m3_prob
    raise ValueError(f"Unknown math skill: {skill_id}")


def create_buggy_robot_case(
    skill_id: str = "make_ten_add", seed: int | None = None
) -> BuggyRobotProblem:
    """Create a skill-matched AI-literacy error-spotting challenge."""
    return build_buggy_case_from_templates(skill_id=skill_id, seed=seed)

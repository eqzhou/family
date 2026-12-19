"""Deterministic builders for the 4 scientific Number Sense Lab pillars."""

from __future__ import annotations

import random

from early_learning.curriculum.catalog import MATH_SKILL_TITLES_ZH
from early_learning.math_engine.m0_m1 import spoilers_for_int
from early_learning.math_engine.models import MathProblem, MathVisualSpec
from early_learning.math_engine.number_sense_labs import (
    _pick_distinct_int,
    build_compare_problem,
    build_number_line_problem,
)
from early_learning.math_engine.shop_catalog import build_mini_shop_problem


def _build_flash_problem(
    pid: str,
    title: str,
    difficulty: int,
    rng: random.Random,
    icon_key: str,
    exclude_answer: str,
) -> MathProblem:
    if difficulty <= 1:
        total = _pick_distinct_int([1, 2, 3, 4, 5, 6], rng, exclude_answer)
        if total == 1:
            group_a, group_b, layout = 1, 0, "dice"
        else:
            if total == 2:
                group_a = 1
            elif total == 3:
                group_a = rng.choice([1, 2])
            elif total == 6:
                group_a = rng.choice([2, 3, 4])
            else:
                group_a = rng.choice([2, 3])
            group_b = total - group_a
            layout = rng.choice(["dice", "split_groups", "ten_frame", "fingers"])
        flash_ms = 2200
    elif difficulty == 2:
        total = _pick_distinct_int([5, 6, 7, 8, 9, 10], rng, exclude_answer)
        group_a = min(5, total) if rng.random() >= 0.45 else rng.randint(2, min(5, total - 1))
        group_b = total - group_a
        layout = rng.choice(["split_groups", "scattered", "ten_frame", "fingers", "rekenrek"])
        flash_ms = 1400
    else:
        total = _pick_distinct_int(list(range(11, 21)), rng, exclude_answer)
        group_a, group_b = 10, total - 10
        layout = rng.choice(["ten_frame", "rekenrek", "split_groups"])
        flash_ms = 1800

    if total == 1:
        hint_1, hint_2, hint_3 = "用手指点着图，数完就停住！", "正中间只有孤单的这颗，仔细看清楚哦！", "正中间只有 1 个！"
    elif difficulty >= 3:
        hint_1 = "先看看有没有凑满 10 的那一整组哦！"
        hint_2 = f"满十盒里有 10 个，外面零散有 {group_b} 个，合起来是多少？"
        hint_3 = f"10 个加上 {group_b} 个，一共有 {total} 个！"
    else:
        hint_1 = "可以用手指点着图案，慢慢数。"
        hint_2 = (
            "从上往下，一行一行数一数。"
            if layout == "dice"
            else f"一边有 {group_a} 个，另一边有 {group_b} 个，合起来是多少？"
        )
        hint_3 = f"一起数一遍，{'、'.join(str(i) for i in range(1, total + 1))}，一共有 {total} 个！"

    return MathProblem(
        problem_id=pid,
        stage="M0" if total <= 6 else "M1" if total <= 10 else "M2",
        skill_id="flash_subitize",
        skill_title_zh=title,
        prompt_zh="看看图里一共有几个？没看清可以再看一次。",
        equation_display="⚡ 快闪识数 ?",
        expected_answer=str(total),
        forbidden_spoiler_tokens=spoilers_for_int(total),
        socratic_hints=[hint_1, hint_2, hint_3],
        visual_spec=MathVisualSpec(
            kind="flash_dots",
            icon_key=icon_key,
            primary_count=total,
            flash_ms=flash_ms,
            flash_layout=layout,  # type: ignore[arg-type]
            flash_group_a=group_a,
            flash_group_b=group_b,
        ),
    )


def build_number_sense_problem(
    skill_id: str,
    pid: str,
    difficulty: int,
    rng: random.Random,
    icon_key: str,
    unit_zh: str,
    *,
    exclude_answer: str = "",
    compare_kind: str = "",
) -> MathProblem | None:
    """Build deterministic problem for any of the 5 number-sense lab skill IDs."""
    title = MATH_SKILL_TITLES_ZH.get(skill_id, skill_id)
    if skill_id == "flash_subitize":
        return _build_flash_problem(pid, title, difficulty, rng, icon_key, exclude_answer)
    if skill_id == "plate_split":
        whole = rng.randint(4, 7) if difficulty <= 1 else rng.randint(6, 10) if difficulty == 2 else rng.randint(11, 20)
        part_a = rng.randint(1, whole - 1)
        part_b = whole - part_a
        return MathProblem(
            problem_id=pid,
            stage="M1" if whole <= 10 else "M2",
            skill_id=skill_id,
            skill_title_zh=title,
            prompt_zh=f"魔术遮盖：一共有 {whole} {unit_zh}，左边盘子已经放了 {part_a} 个，右边盖起来的盘子里藏着几个？",
            equation_display=f"{whole} = {part_a} + ?",
            expected_answer=str(part_b),
            forbidden_spoiler_tokens=spoilers_for_int(part_b),
            socratic_hints=[
                "把左盘的数量记在心里，接着往后数到总数，看看藏了几个？",
                "如果总数超过 10，可以先想怎么凑满 10，再看还差多少！",
                f"{whole} 可以分成 {part_a} 和 {part_b}，右边盘子藏着 {part_b} 个！",
            ],
            visual_spec=MathVisualSpec(
                kind="plate_split",
                icon_key=icon_key,
                whole=whole,
                part_a=part_a,
                part_b=part_b,
                missing_slot="part_b",
            ),
        )
    if skill_id == "compare_diff":
        return build_compare_problem(pid, title, difficulty, rng, icon_key, unit_zh, exclude_answer, compare_kind)
    if skill_id == "number_line_hop":
        return build_number_line_problem(pid, title, difficulty, rng)
    if skill_id == "mini_shop_coins":
        return build_mini_shop_problem(pid, title, difficulty, rng, exclude_answer=exclude_answer)
    return None

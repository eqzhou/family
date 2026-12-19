"""Deterministic builders for Number Line hop and Compare Diff lab challenges."""

from __future__ import annotations

import random

from early_learning.math_engine.m0_m1 import spoilers_for_int
from early_learning.math_engine.models import MathProblem, MathVisualSpec


def _pick_distinct_int(
    candidates: list[int],
    rng: random.Random,
    exclude_answer: str,
) -> int:
    """Choose a candidate integer, excluding ``exclude_answer`` when alternatives remain."""
    cleaned = exclude_answer.strip()
    if cleaned.isdigit():
        excluded = int(cleaned)
        filtered = [c for c in candidates if c != excluded]
        if filtered:
            return rng.choice(filtered)
    return rng.choice(candidates)


def build_compare_problem(
    pid: str,
    title: str,
    difficulty: int,
    rng: random.Random,
    icon_key: str,
    unit_zh: str,
    exclude_answer: str,
    compare_kind: str = "",
) -> MathProblem:
    """Build 4-mode comparison problems preserving legacy diff=2 invariants when unrequested."""
    requested = compare_kind if compare_kind in {"more", "fewer", "add_to_equal", "move_to_equal"} else ""
    q_kind = requested or rng.choice(["more", "fewer", "add_to_equal"])

    if q_kind == "move_to_equal":
        if difficulty <= 1:
            top = rng.randint(5, 9)
            diff_pool = [d for d in (2, 4) if top - d >= 1]
        else:
            top = rng.randint(11, 18)
            diff_pool = [2, 4, 6]
        diff = rng.choice(diff_pool)
        ans_choices = [d for d in diff_pool if str(d // 2) != exclude_answer.strip()]
        if ans_choices:
            diff = rng.choice(ans_choices)
        bottom = top - diff
        answer_val = diff // 2
    else:
        if difficulty <= 1:
            top = rng.randint(5, 9)
            diff_candidates = [d for d in range(1, min(4, top - 2) + 1)]
        else:
            top = rng.randint(11, 18)
            diff_candidates = list(range(2, 7))
        diff = _pick_distinct_int(diff_candidates, rng, exclude_answer)
        bottom = top - diff
        answer_val = diff

    flip_rows = rng.choice([True, False]) if requested != "" or difficulty >= 2 else False
    long_side = "下面" if flip_rows else "上面"
    short_side = "上面" if flip_rows else "下面"
    if q_kind == "more":
        prompt = f"手拉手对齐比一比，{long_side}比{short_side}多出几个？"
        eq = f"{top} 比 {bottom} 多 ?"
        hint_2 = "把前面手拉手配成对的都遮住，只数后面多出来、独自站着的有几个？"
        hint_3 = f"{top} 比 {bottom} 多出来 {diff} 个（{top} - {bottom} = {diff}）！"
    elif q_kind == "fewer":
        prompt = f"手拉手对齐比一比，{short_side}比{long_side}少几个？"
        eq = f"{bottom} 比 {top} 少 ?"
        hint_2 = "少几个就是空着没配到对的位子有几个！"
        hint_3 = f"{bottom} 比 {top} 少 {diff} 个（{top} - {bottom} = {diff}）！"
    elif q_kind == "add_to_equal":
        prompt = f"想让两排一样多，要给{short_side}再添上几个？"
        eq = f"{bottom} + ? = {top}"
        hint_2 = "数一数短的那一排还空着几个虚线位置，添上就能追平啦！"
        hint_3 = f"给{short_side}再添 {diff} 个，两排就都是 {top} 个一样多啦！"
    else:
        prompt = f"移多补少：从{long_side}移几个到{short_side}，两排就一样多？"
        eq = f"{top} 和 {bottom} 移 ? 个平齐"
        hint_2 = f"多出来的 {diff} 个不能全搬走哦！要把多出来的那一半移过去！"
        hint_3 = f"多出 {diff} 个，移一半也就是 {answer_val} 个过去，两排就都是 {bottom + answer_val} 个啦！"

    return MathProblem(
        problem_id=pid,
        stage="M1" if difficulty <= 1 else "M2",
        skill_id="compare_diff",
        skill_title_zh=title,
        prompt_zh=f"一排 {top} {unit_zh}、一排 {bottom} 颗小星星。{prompt}",
        equation_display=eq,
        expected_answer=str(answer_val),
        forbidden_spoiler_tokens=spoilers_for_int(answer_val),
        socratic_hints=[
            "先点‘手拉手配对’让上下两排一对一对齐，看清楚多出来的那一截！",
            hint_2,
            hint_3,
        ],
        visual_spec=MathVisualSpec(
            kind="compare_diff",
            icon_key=icon_key,
            secondary_icon_key="star_blue",
            left_count=top,
            right_count=bottom,
            compare_target="less" if q_kind == "fewer" else "more",
            compare_question_kind=q_kind,  # type: ignore[arg-type]
            compare_flip_rows=flip_rows,
        ),
    )


def build_number_line_problem(
    pid: str,
    title: str,
    difficulty: int,
    rng: random.Random,
) -> MathProblem:
    """Build 0–10 or 0–20 target-hop, missing-delta, or two-step number-line problems."""
    line_max = 10 if difficulty <= 1 else 20
    q_kind = "target" if line_max == 10 else rng.choice(["target", "missing_delta", "two_step"])

    if q_kind == "missing_delta":
        go_right = rng.choice([True, False])
        if go_right:
            start = rng.randint(4, 11)
            delta = rng.randint(3, min(8, line_max - start))
            target = start + delta
            expr = f"{start} + ? = {target}"
            prompt = f"小青蛙从 {start} 向右跳到 {target}，猜猜它一共跳了几步？"
            hint_1 = f"让小青蛙从 {start} 出发，数一数向右跳几下能落在 {target}！"
        else:
            start = rng.randint(10, 19)
            delta = -rng.randint(3, min(8, start - 2))
            target = start + delta
            expr = f"{start} - ? = {target}"
            prompt = f"小青蛙从 {start} 向左跳到 {target}，猜猜它一共往回跳了几步？"
            hint_1 = f"让小青蛙从 {start} 往回跳，数清楚跳了几下停在 {target}！"
        steps_ans = abs(delta)
        return MathProblem(
            problem_id=pid,
            stage="M2",
            skill_id="number_line_hop",
            skill_title_zh=title,
            prompt_zh=prompt,
            equation_display=expr,
            expected_answer=str(steps_ans),
            forbidden_spoiler_tokens=spoilers_for_int(steps_ans),
            socratic_hints=[
                hint_1,
                "先看看可以先跳到 10 凑整，再看还差几步到终点！",
                f"从 {start} 到 {target} 正好跳了 {steps_ans} 步！",
            ],
            visual_spec=MathVisualSpec(
                kind="number_line",
                icon_key="frog",
                line_max=line_max,
                line_start=start,
                line_delta=delta,
                line_target=target,
                line_mode="hop",
                line_question_kind="missing_delta",
            ),
        )

    if q_kind == "two_step":
        start = rng.randint(5, 11)
        d1 = rng.randint(4, min(8, line_max - start))
        mid = start + d1
        d2 = -rng.randint(2, min(6, mid - 1))
        target = mid + d2
        return MathProblem(
            problem_id=pid,
            stage="M2",
            skill_id="number_line_hop",
            skill_title_zh=title,
            prompt_zh=f"两步连跳：小青蛙从 {start} 先向右跳 {d1} 步，再向左跳 {abs(d2)} 步，最后停在几？",
            equation_display=f"{start} + {d1} - {abs(d2)} = ?",
            expected_answer=str(target),
            forbidden_spoiler_tokens=spoilers_for_int(target),
            socratic_hints=[
                f"先用‘+5’或‘先跳到 10’带小青蛙向右跳 {d1} 步，看看中间停在哪！",
                f"从中间站 {mid} 再向左往回跳 {abs(d2)} 步！",
                f"{start} + {d1} = {mid}，再减 {abs(d2)} 最后停在 {target}！",
            ],
            visual_spec=MathVisualSpec(
                kind="number_line",
                icon_key="frog",
                line_max=line_max,
                line_start=start,
                line_delta=d1,
                line_delta_2=d2,
                line_target=target,
                line_mode="hop",
                line_question_kind="two_step",
            ),
        )

    is_add = rng.choice([True, False])
    if is_add:
        start = rng.randint(2, 6) if line_max == 10 else rng.randint(6, 13)
        delta = (
            rng.randint(2, min(4, line_max - start))
            if line_max == 10
            else rng.randint(3, min(6, line_max - start))
        )
        target = start + delta
        expr = f"{start} + {delta} = ?"
        prompt = f"小青蛙站在数轴的 {start} 上，向右往前跳 {delta} 步，会落在数字几？"
        hint_1 = f"点‘往前跳’帮小青蛙从 {start} 出发向右一格格跳过去，数清楚跳了几下哦！"
        hint_2 = "向右跳数字会越变越大，跟着小青蛙的落脚点再数一遍看看停在哪里？"
    else:
        start = rng.randint(5, 10) if line_max == 10 else rng.randint(11, 18)
        delta = (
            rng.randint(2, min(4, start - 1))
            if line_max == 10
            else rng.randint(3, min(6, start - 2))
        )
        target = start - delta
        expr = f"{start} - {delta} = ?"
        prompt = f"小青蛙站在数轴的 {start} 上，向左往回跳 {delta} 步，会落在数字几？"
        hint_1 = f"点‘往回跳’帮小青蛙从 {start} 出发向左倒着跳过去，数清楚跳了几下哦！"
        hint_2 = "往左跳数字会越变越小，跟着小青蛙的落脚点倒数看看停在哪里？"

    return MathProblem(
        problem_id=pid,
        stage="M1" if line_max == 10 else "M2",
        skill_id="number_line_hop",
        skill_title_zh=title,
        prompt_zh=prompt,
        equation_display=expr,
        expected_answer=str(target),
        forbidden_spoiler_tokens=spoilers_for_int(target),
        socratic_hints=[
            hint_1,
            hint_2,
            f"从 {start} {'往前' if is_add else '往回'}跳 {delta} 步，正好落在 {target} 上！",
        ],
        visual_spec=MathVisualSpec(
            kind="number_line",
            icon_key="frog",
            line_max=line_max,
            line_start=start,
            line_delta=delta if is_add else -delta,
            line_target=target,
            line_mode="hop",
            line_question_kind="target",
        ),
    )

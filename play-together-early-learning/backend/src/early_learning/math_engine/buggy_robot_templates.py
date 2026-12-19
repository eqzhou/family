"""Skill-matched Buggy Robot Bobo error-spotting templates with mini visuals & fix choices."""

from __future__ import annotations

import random
import uuid

from early_learning.curriculum.catalog import MATH_SKILLS_BY_STAGE
from early_learning.math_engine.models import BuggyRobotProblem, BuggyStep


def _make_fix_choices(true_ans: int, wrong_ans: int, rng: random.Random) -> list[str]:
    pool = {true_ans, wrong_ans}
    for delta in (-2, -1, 1, 2, 3, -3):
        cand = true_ans + delta
        if cand >= 0 and len(pool) < 4:
            pool.add(cand)
    choices = [str(v) for v in pool]
    rng.shuffle(choices)
    return choices


def build_buggy_case_from_templates(
    skill_id: str = "make_ten_add", seed: int | None = None
) -> BuggyRobotProblem:
    """Generate one of 7 skill-matched error-spotting challenges with visual data & fix options."""
    rng = random.Random(seed)
    error_step = rng.randrange(3)
    pid = f"buggy-{uuid.uuid4().hex[:8]}"

    # 1. Counting skip (M0/M1 skills) — keeps exact question_expr "{a} + {b} = ?" contract
    if skill_id in (*MATH_SKILLS_BY_STAGE["M0"], *MATH_SKILLS_BY_STAGE["M1"]):
        a, b = rng.randint(2, 4), rng.randint(2, 4)
        left = a + int(error_step == 0)
        right = b + int(error_step == 1)
        wrong_answer = left + right + int(error_step == 2)
        notes = [
            ("先记下左边的星星", f"左边有 {left} 颗"),
            ("再记下右边的星星", f"右边有 {right} 颗"),
            ("把两边的星星合起来", f"{left} + {right} = {wrong_answer}"),
        ]
        true_ans = a + b
        return BuggyRobotProblem(
            problem_id=pid,
            skill_id=skill_id,
            intro_voice_zh=f"左边有 {a} 颗星星，右边有 {b} 颗。波波算成了 {wrong_answer}，从哪一步开始出错了呢？",
            question_expr=f"{a} + {b} = ?",
            steps=[BuggyStep(step_index=i, text_zh=f"第{i + 1}步：{lbl}", math_expr=expr) for i, (lbl, expr) in enumerate(notes)],
            buggy_step_index=error_step,
            robot_wrong_answer=str(wrong_answer),
            true_answer=str(true_ans),
            explain_fix_zh=f"第{error_step + 1}步开始算错了。左边应记 {a} 颗，右边应记 {b} 颗，合起来是 {true_ans} 颗。",
            visual_kind="count_groups",
            visual_data={"left": a, "right": b, "icon": "star"},
            fix_choices=_make_fix_choices(true_ans, wrong_answer, rng),
        )

    # 2. Break-ten borrow error
    if skill_id == "break_ten_sub":
        whole = rng.randint(12, 16)
        ones = whole - 10
        sub = rng.randint(ones + 2, 9)
        true_ans = whole - sub
        from_ten = 10 - sub
        if error_step == 0:
            notes = [
                ("先从整盒 10 个里拿走减数", f"10 - {sub} = {from_ten + 1}"),
                ("加上旁边零散的个位", f"{from_ten + 1} + {ones} = {true_ans + 1}"),
                ("报出最后答案", f"还剩 {true_ans + 1} 个"),
            ]
            wrong_answer = true_ans + 1
        elif error_step == 1:
            notes = [
                ("先从整盒 10 个里拿走减数", f"10 - {sub} = {from_ten}"),
                ("把剩下的和零散个位合起来", f"{from_ten} + {ones} = {from_ten}"),
                ("报出最后答案", f"还剩 {from_ten} 个"),
            ]
            wrong_answer = from_ten
        else:
            wrong_answer = max(0, true_ans - 1)
            notes = [
                ("先从整盒 10 个里拿走减数", f"10 - {sub} = {from_ten}"),
                ("把剩下的和零散个位合起来", f"{from_ten} + {ones} = {true_ans}"),
                ("报出最后答案", f"所以是 {wrong_answer}"),
            ]
        return BuggyRobotProblem(
            problem_id=pid,
            skill_id=skill_id,
            intro_voice_zh=f"破十法算 {whole} 减 {sub}，波波算成了 {wrong_answer}，哪一步漏掉或者算错啦？",
            question_expr=f"{whole} - {sub} = ?",
            steps=[BuggyStep(step_index=i, text_zh=f"第{i + 1}步：{lbl}", math_expr=expr) for i, (lbl, expr) in enumerate(notes)],
            buggy_step_index=error_step,
            robot_wrong_answer=str(wrong_answer),
            true_answer=str(true_ans),
            explain_fix_zh=f"第{error_step + 1}步错了！应先算 10 - {sub} = {from_ten}，再加上零散的 {ones}，等于 {true_ans}。",
            visual_kind="dual_ten_frame",
            visual_data={"whole": whole, "sub": sub},
            fix_choices=_make_fix_choices(true_ans, wrong_answer, rng),
        )

    # 3. Number-line wrong direction
    if skill_id == "number_line_hop":
        start = rng.randint(6, 10)
        delta = rng.randint(2, 4)
        true_ans = start + delta
        wrong_ans = start - delta
        notes = [
            ("小青蛙站好起点", f"从 {start} 出发"),
            ("看到加号确定方向", f"向左往回跳 {delta} 步"),
            ("读出落脚数字", f"{start} - {delta} = {wrong_ans}"),
        ]
        return BuggyRobotProblem(
            problem_id=pid,
            skill_id=skill_id,
            intro_voice_zh=f"小青蛙从 {start} 往右跳 {delta} 步（{start} + {delta}），波波跳到 {wrong_ans} 啦，哪里不对？",
            question_expr=f"{start} + {delta} = ?",
            steps=[BuggyStep(step_index=i, text_zh=f"第{i + 1}步：{lbl}", math_expr=expr) for i, (lbl, expr) in enumerate(notes)],
            buggy_step_index=1,
            robot_wrong_answer=str(wrong_ans),
            true_answer=str(true_ans),
            explain_fix_zh=f"第2步跳反方向啦！加法要向右往前跳，{start} + {delta} = {true_ans}。",
            visual_kind="number_line",
            visual_data={"start": start, "delta": delta, "wrong": wrong_ans},
            fix_choices=_make_fix_choices(true_ans, wrong_ans, rng),
        )

    # 4. Mini-shop change slip
    if skill_id == "mini_shop_coins":
        price = rng.randint(4, 8)
        true_ans = 10 - price
        wrong_ans = true_ans + 1 if error_step != 1 else max(1, true_ans - 1)
        notes = [
            ("顾客付了一张 10 元", "实付 10 元"),
            ("看清商品标价", f"标价 {price + (1 if error_step == 1 else 0)} 元"),
            ("计算应该找回几元", f"10 - {price + (1 if error_step == 1 else 0)} = {wrong_ans}"),
        ]
        step_err = 1 if error_step == 1 else 2
        return BuggyRobotProblem(
            problem_id=pid,
            skill_id=skill_id,
            intro_voice_zh=f"商品标价 {price} 元，付 10 元，波波找回 {wrong_ans} 元，快帮顾客查查哪步算错啦！",
            question_expr=f"10 - {price} = ?",
            steps=[BuggyStep(step_index=i, text_zh=f"第{i + 1}步：{lbl}", math_expr=expr) for i, (lbl, expr) in enumerate(notes)],
            buggy_step_index=step_err,
            robot_wrong_answer=str(wrong_ans),
            true_answer=str(true_ans),
            explain_fix_zh=f"第{step_err + 1}步出错了！标价 {price} 元，10 - {price} = {true_ans} 元。",
            visual_kind="shop_change",
            visual_data={"paid": 10, "price": price},
            fix_choices=_make_fix_choices(true_ans, wrong_ans, rng),
        )

    # 5. Reverse-story sign flip
    if skill_id in ("reverse_story", "word_problem_1step", "word_problem_2step"):
        eaten = rng.randint(2, 4)
        remain = rng.randint(5, 8)
        true_ans = remain + eaten
        wrong_ans = remain - eaten
        notes = [
            ("记下吃掉和剩下的数量", f"吃 {eaten} 个，剩 {remain} 个"),
            ("列算式找原来的数量", f"{remain} - {eaten} = {wrong_ans}"),
            ("说出答案", f"原来有 {wrong_ans} 个"),
        ]
        return BuggyRobotProblem(
            problem_id=pid,
            skill_id=skill_id,
            intro_voice_zh=f"吃掉 {eaten} 个后还剩 {remain} 个，波波算成原来有 {wrong_ans} 个，哪一步想反了？",
            question_expr=f"? - {eaten} = {remain}",
            steps=[BuggyStep(step_index=i, text_zh=f"第{i + 1}步：{lbl}", math_expr=expr) for i, (lbl, expr) in enumerate(notes)],
            buggy_step_index=1,
            robot_wrong_answer=str(wrong_ans),
            true_answer=str(true_ans),
            explain_fix_zh=f"第2步加减想反啦！求原来的数量要把吃掉的 {eaten} 和剩下的 {remain} 加起来，等于 {true_ans}！",
            visual_kind="reverse_plate",
            visual_data={"eaten": eaten, "remain": remain},
            fix_choices=_make_fix_choices(true_ans, wrong_ans, rng),
        )

    # 6. Balance wrong side
    if skill_id in ("balance_logic", "balance_substitute", "fair_share", "fair_share_groups"):
        right_known = rng.randint(3, 6)
        true_ans = rng.randint(2, 5)
        left_total = right_known + true_ans
        wrong_ans = left_total + right_known
        notes = [
            ("天平平平的两边一样重", f"左盘 = {left_total}"),
            ("列式找右盘神秘盒子", f"[?] = {left_total} + {right_known}"),
            ("算出神秘盒子", f"[?] = {wrong_ans}"),
        ]
        return BuggyRobotProblem(
            problem_id=pid,
            skill_id=skill_id,
            intro_voice_zh=f"天平左边重 {left_total}，右边有 {right_known} 和神秘盒子，波波算出 {wrong_ans}，哪里算错啦？",
            question_expr=f"{left_total} = {right_known} + [?]",
            steps=[BuggyStep(step_index=i, text_zh=f"第{i + 1}步：{lbl}", math_expr=expr) for i, (lbl, expr) in enumerate(notes)],
            buggy_step_index=1,
            robot_wrong_answer=str(wrong_ans),
            true_answer=str(true_ans),
            explain_fix_zh=f"第2步加错边啦！应该用 {left_total} 减去 {right_known}，神秘盒子是 {true_ans}！",
            visual_kind="balance",
            visual_data={"left": left_total, "right_known": right_known},
            fix_choices=_make_fix_choices(true_ans, wrong_ans, rng),
        )

    # 7. Default Make-ten add — preserves exact "{a} {op} {b} = {result}" contract
    a = rng.choice([7, 8, 9])
    need = 10 - a
    b = rng.randint(need + 2, 7)
    moved = need + int(error_step == 0)
    remaining = b - moved + int(error_step == 1)
    wrong_answer = 10 + remaining + int(error_step == 2)
    notes = [
        ("从右边搬几颗给左边凑十", f"{a} + {moved} = 10"),
        ("记下右边剩下多少", f"{b} - {moved} = {remaining}"),
        ("把十和剩下的数合起来", f"10 + {remaining} = {wrong_answer}"),
    ]
    true_ans = a + b
    return BuggyRobotProblem(
        problem_id=pid,
        skill_id=skill_id,
        intro_voice_zh=f"波波想用凑十法计算 {a} 加 {b}。波波算成了 {wrong_answer}，从哪一步开始出错了呢？",
        question_expr=f"{a} + {b} = ?",
        steps=[BuggyStep(step_index=i, text_zh=f"第{i + 1}步：{lbl}", math_expr=expr) for i, (lbl, expr) in enumerate(notes)],
        buggy_step_index=error_step,
        robot_wrong_answer=str(wrong_answer),
        true_answer=str(true_ans),
        explain_fix_zh=f"第{error_step + 1}步开始算错了。应搬 {need} 颗来凑十，右边剩 {b - need} 颗，合起来是 {true_ans} 颗。",
        visual_kind="make_ten",
        visual_data={"a": a, "b": b},
        fix_choices=_make_fix_choices(true_ans, wrong_answer, rng),
    )

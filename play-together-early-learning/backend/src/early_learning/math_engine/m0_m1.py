"""Stage M0 and M1 deterministic math builders."""

from __future__ import annotations

import random

from early_learning.curriculum.catalog import COUNTABLE_ICONS, MATH_SKILL_TITLES_ZH
from early_learning.math_engine.models import MathProblem, MathVisualSpec

NUM_ZH: dict[int, str] = {
    0: "零",
    1: "一",
    2: "二",
    3: "三",
    4: "四",
    5: "五",
    6: "六",
    7: "七",
    8: "八",
    9: "九",
    10: "十",
    11: "十一",
    12: "十二",
    13: "十三",
    14: "十四",
    15: "十五",
    16: "十六",
    17: "十七",
    18: "十八",
    19: "十九",
    20: "二十",
}


_EDIBLE_ICONS = frozenset({"strawberry", "apple"})
_ICON_NOUN_ZH: dict[str, str] = {key: unit[1:] for key, unit in COUNTABLE_ICONS}


def spoilers_for_int(val: int) -> list[str]:
    tokens = [str(val)]
    if val in NUM_ZH:
        tokens.append(NUM_ZH[val])
    return tokens


def build_m0_m1_problem(
    skill_id: str,
    pid: str,
    difficulty: int,
    rng: random.Random,
    icon_key: str,
    unit_zh: str,
) -> MathProblem | None:
    """Build M0 or M1 math problem if skill_id belongs to M0/M1."""
    title = MATH_SKILL_TITLES_ZH.get(skill_id, skill_id)

    if skill_id in ("count_1_5", "subitize_5"):
        n = rng.randint(1, 5)
        prompt = (
            f"一眼看过去，五格阵里有几{unit_zh}呀？"
            if skill_id == "subitize_5"
            else f"用小手指点一点，一共有几{unit_zh}？"
        )
        return MathProblem(
            problem_id=pid,
            stage="M0",
            skill_id=skill_id,
            skill_title_zh=title,
            prompt_zh=prompt,
            equation_display="?",
            expected_answer=str(n),
            forbidden_spoiler_tokens=spoilers_for_int(n),
            socratic_hints=[
                "从左边第一格开始，点一个数一下，看看停在哪里？",
                f"五格阵一共有 5 个小房间，现在空着 {5 - n} 个小房间哦！",
                f"我们一起数：{', '.join(str(i) for i in range(1, n + 1))}，一共是 {n}！",
            ],
            visual_spec=MathVisualSpec(
                kind="ten_frame", icon_key=icon_key, frame_cells=5, primary_count=n
            ),
        )

    if skill_id == "compare_amount":
        left = rng.randint(2, 6)
        right = rng.choice([x for x in range(1, 7) if x != left])
        ask_more = rng.choice([True, False])
        ans = "左边" if (left > right) == ask_more else "右边"
        word = "多" if ask_more else "少"
        return MathProblem(
            problem_id=pid,
            stage="M0",
            skill_id=skill_id,
            skill_title_zh=title,
            prompt_zh=f"比一比，哪一边的图案更{word}呢？",
            equation_display=f"哪边更{word}？",
            input_mode="choice",
            choices=["左边", "右边"],
            expected_answer=ans,
            forbidden_spoiler_tokens=[ans],
            socratic_hints=[
                "试着把左边和右边一个对一个连起来看看，谁还有多出来的？",
                f"先数数左边有几个，再数数右边有几个，比一比谁更{word}？",
                f"左边有 {left} 个，右边有 {right} 个，所以更{word}的是{ans}哦！",
            ],
            visual_spec=MathVisualSpec(
                kind="compare_groups",
                icon_key=icon_key,
                secondary_icon_key="star",
                left_count=left,
                right_count=right,
                compare_target="more" if ask_more else "less",
            ),
        )

    if skill_id == "pattern_ab":
        icons = [item[0] for item in rng.sample(COUNTABLE_ICONS, 3)]
        a, b, c = icons[0], icons[1], icons[2]
        blank_idx = -1
        if difficulty >= 2:
            mode = rng.choice(["AABB", "ABB", "ABC", "MID_AB"])
            if mode == "AABB":
                seq, ans_icon = [a, a, b, b, a], a
            elif mode == "ABB":
                seq, ans_icon = [a, b, b, a, b], b
            elif mode == "ABC":
                seq, ans_icon = [a, b, c, a, b], c
            else:
                full = [a, b, a, b, a, b]
                blank_idx = rng.choice([1, 2, 3])
                ans_icon = full[blank_idx]
                seq = full
        else:
            seq, ans_icon = [a, b, a, b, a], b
        ans_name_zh = _ICON_NOUN_ZH.get(ans_icon, ans_icon)
        shuffled_choices = [a, b, c]
        rng.shuffle(shuffled_choices)
        return MathProblem(
            problem_id=pid,
            stage="M0",
            skill_id=skill_id,
            skill_title_zh=title,
            prompt_zh="规律小火车开来啦！想一想，问号车厢应该坐谁呢？",
            equation_display="规律接龙 ?",
            input_mode="choice",
            choices=shuffled_choices,
            expected_answer=ans_icon,
            forbidden_spoiler_tokens=[ans_icon, ans_name_zh],
            socratic_hints=[
                "大声把车厢里的图案按顺序念出来，听听节奏是怎么重复的？",
                "看看前面每几个图案是一组好朋友在排队呢？",
                f"按照规律排下去，问号车厢轮到{ans_name_zh}上车啦！",
            ],
            visual_spec=MathVisualSpec(
                kind="pattern_train",
                icon_key=a,
                sequence_icons=seq,
                choice_options=shuffled_choices,
                pattern_blank_index=blank_idx,
            ),
        )

    if skill_id == "count_6_10":
        n = rng.randint(6, 10)
        return MathProblem(
            problem_id=pid,
            stage="M1",
            skill_id=skill_id,
            skill_title_zh=title,
            prompt_zh=f"上面一排满格是 5 个，快看十格阵里一共有几{unit_zh}？",
            equation_display=f"5 + {n - 5} = ?",
            expected_answer=str(n),
            forbidden_spoiler_tokens=spoilers_for_int(n),
            socratic_hints=[
                "不用从 1 重头数哦！第一排装满了就是 5，从 5 接着往下数试试？",
                f"第一排有 5 个，第二排有 {n - 5} 个，合起来是多少呢？",
                f"5 再往下数 {n - 5} 个，一共是 {n}！",
            ],
            visual_spec=MathVisualSpec(
                kind="ten_frame", icon_key=icon_key, frame_cells=10, primary_count=n
            ),
        )

    if skill_id in ("bonds_5", "bonds_10"):
        whole = 5 if skill_id == "bonds_5" else 10
        part_a = rng.randint(1, whole - 1)
        part_b = whole - part_a
        return MathProblem(
            problem_id=pid,
            stage="M1",
            skill_id=skill_id,
            skill_title_zh=title,
            prompt_zh=f"数字大树总共有 {whole} {unit_zh}，左边分到了 {part_a} 个，右边藏着几个好朋友？",
            equation_display=f"{part_a} + ? = {whole}",
            expected_answer=str(part_b),
            forbidden_spoiler_tokens=spoilers_for_int(part_b),
            socratic_hints=[
                f"看看 {whole} 格子里已经放了 {part_a} 个，还空着几个格子没坐满？",
                f"伸出小手比一比，{part_a} 再添上几就能凑满 {whole} 啦？",
                f"{part_a} 和 {part_b} 是凑成 {whole} 的好朋友，答案是 {part_b}！",
            ],
            visual_spec=MathVisualSpec(
                kind="number_bond",
                icon_key=icon_key,
                whole=whole,
                part_a=part_a,
                part_b=part_b,
                missing_slot="part_b",
            ),
        )

    if skill_id == "add_sub_10":
        if rng.choice([True, False]):
            a = rng.randint(2, 6)
            b = rng.randint(1, 10 - a)
            ans_int = a + b
            add_verb = "又添了" if icon_key in _EDIBLE_ICONS or icon_key in ("star", "car") else "又来了"
            return MathProblem(
                problem_id=pid,
                stage="M1",
                skill_id=skill_id,
                skill_title_zh=title,
                prompt_zh=f"原来有 {a} {unit_zh}，{add_verb} {b} 个，现在合起来有几个？",
                equation_display=f"{a} + {b} = ?",
                expected_answer=str(ans_int),
                forbidden_spoiler_tokens=spoilers_for_int(ans_int),
                socratic_hints=[
                    f"看着十格阵里两种颜色的图案，从 {a} 接着往后数 {b} 步看看！",
                    "把两种颜色合在一起数一数，第一排满 5 个了吗？",
                    f"{a} 加上 {b} 合起来一共是 {ans_int} 哦！",
                ],
                visual_spec=MathVisualSpec(
                    kind="ten_frame",
                    icon_key=icon_key,
                    secondary_icon_key="star",
                    frame_cells=10,
                    primary_count=a,
                    secondary_count=b,
                ),
            )
        whole = rng.randint(5, 10)
        take = rng.randint(1, whole - 1)
        rem = whole - take
        take_verb = "吃掉了" if icon_key in _EDIBLE_ICONS else "拿走了"
        return MathProblem(
            problem_id=pid,
            stage="M1",
            skill_id=skill_id,
            skill_title_zh=title,
            prompt_zh=f"原来有 {whole} {unit_zh}，{take_verb} {take} 个，还剩下几个呀？",
            equation_display=f"{whole} - {take} = ?",
            expected_answer=str(rem),
            forbidden_spoiler_tokens=spoilers_for_int(rem),
            socratic_hints=[
                f"从 {whole} 个里面拿走 {take} 个，我们可以倒着往回数 {take} 下试试！",
                f"想想分合树：{take} 和几合起来正好是 {whole} 呢？",
                f"{whole} 拿走 {take} 个，还剩下 {rem} 个！",
            ],
            visual_spec=MathVisualSpec(
                kind="number_bond",
                icon_key=icon_key,
                whole=whole,
                part_a=take,
                part_b=rem,
                missing_slot="part_b",
            ),
        )

    return None

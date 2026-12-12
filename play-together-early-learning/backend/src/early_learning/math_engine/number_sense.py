"""Deterministic builders for the 4 scientific Number Sense Lab pillars.

Covers:
1. Flash Subitizing (dice / conceptual 2-group / scattered dot clusters)
2. Mental Number Line (frog-hop addition/subtraction + unmarked position estimation)
3. Open-Ended Plate Splitting (Part-Part-Whole multi-decomposition)
4. 1-to-1 Pairing Difference Comparison & Mini Picture-Book Coin Shop (1 / 5 / 10 yuan)
"""

from __future__ import annotations

import random

from early_learning.curriculum.catalog import MATH_SKILL_TITLES_ZH
from early_learning.math_engine.m0_m1 import spoilers_for_int
from early_learning.math_engine.models import MathProblem, MathVisualSpec

_SHOP_CATALOG: tuple[tuple[str, str, int], ...] = (
    ("strawberry", "新鲜草莓", 3),
    ("apple", "脆甜红苹果", 4),
    ("cup", "星星陶瓷杯", 6),
    ("duck", "毛绒小黄鸭", 7),
    ("dino", "绿恐龙玩偶", 8),
    ("hat", "紫色遮阳帽", 9),
    ("car", "复古小蓝车", 12),
    ("bus", "绘本小巴士", 15),
)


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


def build_number_sense_problem(
    skill_id: str,
    pid: str,
    difficulty: int,
    rng: random.Random,
    icon_key: str,
    unit_zh: str,
    *,
    exclude_answer: str = "",
) -> MathProblem | None:
    """Build deterministic problem for any of the 5 number-sense lab skill IDs."""
    title = MATH_SKILL_TITLES_ZH.get(skill_id, skill_id)

    if skill_id == "flash_subitize":
        if difficulty <= 1:
            total = _pick_distinct_int([1, 2, 3, 4, 5, 6], rng, exclude_answer)
            if total == 1:
                group_a, group_b = 1, 0
                layout = "dice"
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
                layout = "dice" if rng.choice([True, False]) else "split_groups"
            flash_ms = 2000
        else:
            total = _pick_distinct_int([5, 6, 7, 8, 9, 10], rng, exclude_answer)
            group_a = rng.randint(2, min(5, total - 1))
            group_b = total - group_a
            layout = rng.choice(["split_groups", "scattered"])
            flash_ms = 1700

        if total == 1:
            hint_1 = "用手指点着图，数完就停住！"
            hint_2 = "正中间只有孤单的这颗，仔细看清楚哦！"
            hint_3 = "正中间只有 1 个！"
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
            stage="M0" if total <= 6 else "M1",
            skill_id=skill_id,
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

    if skill_id == "plate_split":
        whole = rng.randint(4, 7) if difficulty <= 1 else rng.randint(6, 10)
        part_a = rng.randint(1, whole - 1)
        part_b = whole - part_a
        return MathProblem(
            problem_id=pid,
            stage="M1",
            skill_id=skill_id,
            skill_title_zh=title,
            prompt_zh=(
                f"一共有 {whole} {unit_zh}，左边盘子已经放了 {part_a} 个，"
                "右边盘子还能放几个好朋友呢？"
            ),
            equation_display=f"{whole} = {part_a} + ?",
            expected_answer=str(part_b),
            forbidden_spoiler_tokens=spoilers_for_int(part_b),
            socratic_hints=[
                "把剩下的果子移到右边盘子里，数一数右边坐下了几个？",
                "把左盘已经摆好的数量记在心里，接着往后数到总数，看看一共添了几个？",
                f"{whole} 可以分成 {part_a} 和 {part_b}，右边盘子放 {part_b} 个！",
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
        top = rng.randint(5, 9) if difficulty <= 1 else rng.randint(7, 10)
        diff = rng.randint(1, min(4, top - 2))
        bottom = top - diff
        return MathProblem(
            problem_id=pid,
            stage="M1",
            skill_id=skill_id,
            skill_title_zh=title,
            prompt_zh=(
                f"上面排了 {top} {unit_zh}，下面排了 {bottom} 颗小星星。"
                "手拉手对齐配对后，上面比下面多出几个？"
            ),
            equation_display=f"{top} 比 {bottom} 多 ?",
            expected_answer=str(diff),
            forbidden_spoiler_tokens=spoilers_for_int(diff),
            socratic_hints=[
                "先点‘手拉手配对’让上下两排一对一拉手，只数后面没拉到手的多余图案哦！",
                "把前面手拉手配成对的都遮住，只数后面多出来、独自站着的有几个？",
                f"{top} 比 {bottom} 多出来 {diff} 个（{top} - {bottom} = {diff}）！",
            ],
            visual_spec=MathVisualSpec(
                kind="compare_diff",
                icon_key=icon_key,
                secondary_icon_key="star_blue",
                left_count=top,
                right_count=bottom,
                compare_target="more",
            ),
        )

    if skill_id == "number_line_hop":
        line_max = 10 if difficulty <= 1 else 20
        is_add = rng.choice([True, False])
        if is_add:
            start = rng.randint(2, 6) if line_max == 10 else rng.randint(6, 13)
            delta = rng.randint(2, min(4, line_max - start)) if line_max == 10 else rng.randint(3, min(6, line_max - start))
            target = start + delta
            expr = f"{start} + {delta} = ?"
            prompt = f"小青蛙站在数轴的 {start} 上，向右往前跳 {delta} 步，会落在数字几？"
            hint_1 = f"点‘往前跳’帮小青蛙从 {start} 出发向右一格格跳过去，数清楚跳了几下哦！"
            hint_2 = "向右跳数字会越变越大，跟着小青蛙的落脚点再数一遍看看停在哪里？"
        else:
            start = rng.randint(5, 10) if line_max == 10 else rng.randint(11, 18)
            delta = rng.randint(2, min(4, start - 1)) if line_max == 10 else rng.randint(3, min(6, start - 2))
            target = start - delta
            expr = f"{start} - {delta} = ?"
            prompt = f"小青蛙站在数轴的 {start} 上，向左往回跳 {delta} 步，会落在数字几？"
            hint_1 = f"点‘往回跳’帮小青蛙从 {start} 出发向左倒着跳过去，数清楚跳了几下哦！"
            hint_2 = "往左跳数字会越变越小，跟着小青蛙的落脚点倒数看看停在哪里？"

        return MathProblem(
            problem_id=pid,
            stage="M1" if line_max == 10 else "M2",
            skill_id=skill_id,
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
                line_mode="hop",
            ),
        )

    if skill_id == "mini_shop_coins":
        make_change = difficulty >= 2 and rng.choice([True, False])
        if make_change:
            item_icon, item_name, price = rng.choice([x for x in _SHOP_CATALOG if 3 <= x[2] <= 9])
            paid = 10
            change = paid - price
            return MathProblem(
                problem_id=pid,
                stage="M2",
                skill_id=skill_id,
                skill_title_zh=title,
                prompt_zh=(
                    f"绘本小商店：{item_name} 标价 {price} 元，用 1 张 10 元纸币付款，"
                    "应该找回几元钱呢？"
                ),
                equation_display=f"10 元 - {price} 元 = ? 元",
                expected_answer=str(change),
                forbidden_spoiler_tokens=spoilers_for_int(change),
                socratic_hints=[
                    f"想想凑 10 好朋友：{price} 元再添上几元就能凑成 10 元啦？",
                    f"可以把 10 元换成十枚 1 元硬币，拿走 {price} 枚付账，手里还剩几枚？",
                    f"10 元减去 {price} 元，应该找回 {change} 元！",
                ],
                visual_spec=MathVisualSpec(
                    kind="mini_shop",
                    icon_key=item_icon,
                    shop_item_name_zh=item_name,
                    shop_price=price,
                    shop_paid=paid,
                    shop_mode="make_change",
                ),
            )

        pool = [x for x in _SHOP_CATALOG if x[2] <= 9] if difficulty <= 1 else list(_SHOP_CATALOG)
        item_icon, item_name, price = rng.choice(pool)
        return MathProblem(
            problem_id=pid,
            stage="M1" if price <= 9 else "M2",
            skill_id=skill_id,
            skill_title_zh=title,
            prompt_zh=f"绘本小商店：想买 {item_name}（标价 {price} 元），用 1 元、5 元、10 元凑出正好 {price} 元吧！",
            equation_display=f"买 {item_name}：{price} 元",
            expected_answer=str(price),
            forbidden_spoiler_tokens=spoilers_for_int(price),
            socratic_hints=[
                "先想想能不能先选一张大面值纸币当主积木，再补上几枚小硬币凑齐哦！",
                "把盘子里的硬币面值加一加，是不是刚好跟标价一样多？",
                f"一共需要凑出正好 {price} 元就能把 {item_name} 带回家！",
            ],
            visual_spec=MathVisualSpec(
                kind="mini_shop",
                icon_key=item_icon,
                shop_item_name_zh=item_name,
                shop_price=price,
                shop_paid=0,
                shop_mode="pay_exact",
            ),
        )

    return None

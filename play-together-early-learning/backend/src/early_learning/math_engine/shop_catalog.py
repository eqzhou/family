"""Expanded 18-item Mini Shop catalog and deterministic challenge builders."""

from __future__ import annotations

import random

from early_learning.math_engine.m0_m1 import spoilers_for_int
from early_learning.math_engine.models import MathProblem, MathVisualSpec

SHOP_CATALOG: tuple[tuple[str, str, int], ...] = (
    ("egg", "小鸡蛋", 1),
    ("banana", "甜香蕉", 2),
    ("strawberry", "新鲜草莓", 3),
    ("apple", "脆甜红苹果", 4),
    ("milk", "香浓小牛奶", 5),
    ("cup", "星星陶瓷杯", 6),
    ("duck", "毛绒小黄鸭", 7),
    ("dino", "绿恐龙玩偶", 8),
    ("hat", "紫色遮阳帽", 9),
    ("kite", "彩虹小风筝", 10),
    ("frog", "跳跳小青蛙", 11),
    ("car", "复古小蓝车", 12),
    ("rabbit", "软萌小兔子", 13),
    ("bear", "棕熊抱抱枕", 14),
    ("bus", "绘本小巴士", 15),
    ("watermelon", "冰镇大西瓜", 16),
    ("umbrella", "魔法小雨伞", 18),
    ("box", "宝藏积木盒", 20),
)


def _excluded_int(exclude_answer: str) -> int | None:
    cleaned = exclude_answer.strip()
    return int(cleaned) if cleaned.isdigit() else None


def build_mini_shop_problem(
    pid: str,
    title: str,
    difficulty: int,
    rng: random.Random,
    *,
    exclude_answer: str = "",
) -> MathProblem:
    """Build exact-pay, 2-item cart total, or 10/20 yuan make-change shop challenges."""
    excluded_num = _excluded_int(exclude_answer)
    if difficulty >= 2:
        mode = rng.choice(["make_change", "cart_two", "pay_exact"])
    else:
        mode = "pay_exact"

    if mode == "make_change":
        paid = rng.choice([10, 20])
        if paid == 10:
            pool = [x for x in SHOP_CATALOG if 2 <= x[2] <= 9]
        else:
            pool = [x for x in SHOP_CATALOG if 8 <= x[2] <= 18]
        distinct = [x for x in pool if paid - x[2] != excluded_num]
        item_icon, item_name, price = rng.choice(distinct or pool)
        change = paid - price
        return MathProblem(
            problem_id=pid,
            stage="M2",
            skill_id="mini_shop_coins",
            skill_title_zh=title,
            prompt_zh=(
                f"绘本小商店：{item_name} 标价 {price} 元，用 1 张 {paid} 元纸币付款，"
                "应该找回几元钱呢？"
            ),
            equation_display=f"{paid} 元 - {price} 元 = ? 元",
            expected_answer=str(change),
            forbidden_spoiler_tokens=spoilers_for_int(change),
            socratic_hints=[
                f"想想凑 {paid} 好朋友：{price} 元再添上几元就能凑成 {paid} 元啦？",
                f"可以用 10 元、5 元、2 元、1 元组合试试，从 {price} 往后数到 {paid} 差几元？",
                f"{paid} 元减去 {price} 元，应该找回 {change} 元！",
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

    if mode == "cart_two":
        candidates: list[tuple[tuple[str, str, int], tuple[str, str, int]]] = []
        small_items = [x for x in SHOP_CATALOG if 2 <= x[2] <= 11]
        for i, first in enumerate(small_items):
            for second in small_items[i + 1 :]:
                total = first[2] + second[2]
                if 7 <= total <= 20 and total != excluded_num:
                    candidates.append((first, second))
        if candidates:
            item_a, item_b = rng.choice(candidates)
            total = item_a[2] + item_b[2]
            return MathProblem(
                problem_id=pid,
                stage="M2",
                skill_id="mini_shop_coins",
                skill_title_zh=title,
                prompt_zh=(
                    f"绘本小商店：同时买 {item_a[1]}（{item_a[2]} 元）和"
                    f" {item_b[1]}（{item_b[2]} 元），一共要付几元钱？用最少张数凑齐更好哦！"
                ),
                equation_display=f"{item_a[2]} 元 + {item_b[2]} 元 = ? 元",
                expected_answer=str(total),
                forbidden_spoiler_tokens=spoilers_for_int(total),
                socratic_hints=[
                    "先把两件宝贝的标价合在一起算一算总数哦！",
                    f"先拿 {item_a[2]} 元，再往上接着数 {item_b[2]} 元试试看！",
                    f"{item_a[2]} 元加 {item_b[2]} 元一共要付 {total} 元！",
                ],
                visual_spec=MathVisualSpec(
                    kind="mini_shop",
                    icon_key=item_a[0],
                    shop_item_name_zh=item_a[1],
                    shop_price=total,
                    shop_paid=item_a[2],
                    shop_second_item_name_zh=item_b[1],
                    shop_second_price=item_b[2],
                    shop_second_icon_key=item_b[0],
                    shop_mode="cart_two",
                ),
            )

    pool = [x for x in SHOP_CATALOG if x[2] <= 10] if difficulty <= 1 else [
        x for x in SHOP_CATALOG if x[2] >= 11
    ]
    distinct_pool = [x for x in pool if x[2] != excluded_num]
    item_icon, item_name, price = rng.choice(distinct_pool or pool)
    return MathProblem(
        problem_id=pid,
        stage="M1" if price <= 10 else "M2",
        skill_id="mini_shop_coins",
        skill_title_zh=title,
        prompt_zh=(
            f"绘本小商店：想买 {item_name}（标价 {price} 元），"
            "用 1 元、2 元、5 元、10 元凑出正好钱数吧！"
        ),
        equation_display=f"买 {item_name}：{price} 元",
        expected_answer=str(price),
        forbidden_spoiler_tokens=spoilers_for_int(price),
        socratic_hints=[
            "先想想能不能选一张大面值纸币当主积木，再补上小硬币凑齐哦！",
            "把托盘里的硬币面值加一加，是不是刚好跟标价一样多？",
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

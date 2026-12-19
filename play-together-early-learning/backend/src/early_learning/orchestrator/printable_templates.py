"""Static/seeded printable tracing (0-20, A-Z) and spatial/CVC/clock templates."""

from __future__ import annotations

import random

from early_learning.orchestrator.models import (
    PrintableAnswerItem,
    PrintableSpatialItem,
    PrintableTracingItem,
)

_NUMBER_STROKES: dict[int, str] = {
    0: "从上方起笔，逆时针画圆",
    1: "从上到下画一竖",
    2: "弯钩向下再横拉",
    3: "上圆弯接下圆弯",
    4: "斜下横折再竖穿",
    5: "短竖弯肚再顶横",
    6: "斜弯下来画小圈",
    7: "先横再斜向下滑",
    8: "像 S 绕回闭成圈",
    9: "先画小圈再竖弯",
    10: "先写 1，再写 0",
}

_LETTER_ANCHORS: tuple[tuple[str, str, str, str], ...] = (
    ("A", "a", "apple", "斜斜左、斜斜右、中间一横"),
    ("B", "b", "bear", "先竖直，再画两个小肚子"),
    ("C", "c", "cat", "像月亮弯弯向左开口"),
    ("D", "d", "duck", "先竖直，再画大大半圆"),
    ("E", "e", "egg", "一竖加上三道横"),
    ("F", "f", "fish", "一竖加上两道横"),
    ("G", "g", "goat", "大弯钩里加短横"),
    ("H", "h", "hat", "两竖中间架小桥"),
    ("I", "i", "igloo", "中间一竖上下盖帽"),
    ("J", "j", "jump", "竖直往下勾向左"),
    ("K", "k", "kite", "一竖再接上下斜线"),
    ("L", "l", "lion", "先竖到底再向右横"),
    ("M", "m", "milk", "两座尖山峰连起来"),
    ("N", "n", "nose", "一竖斜下再一竖"),
    ("O", "o", "octopus", "圆溜溜画一个大圈"),
    ("P", "p", "pig", "先一竖再画右上圆"),
    ("Q", "q", "queen", "画大圈加一根小尾巴"),
    ("R", "r", "rabbit", "先写 P 再伸一条斜腿"),
    ("S", "s", "sun", "像小蛇扭一扭弯下来"),
    ("T", "t", "num_10", "先画屋顶横再居中竖"),
    ("U", "u", "umbrella", "弯弯笑脸往上提"),
    ("V", "v", "van", "斜下再斜上尖尖底"),
    ("W", "w", "watermelon", "两个 V 手拉手"),
    ("X", "x", "fox", "两条斜线交叉抱抱"),
    ("Y", "y", "color_yellow", "上面小 V 下面一竖"),
    ("Z", "z", "zebra", "横—斜下—再横"),
)

_CVC_INITIAL_POOL: tuple[tuple[str, str, str], ...] = (
    ("cat", "c", "at"),
    ("hat", "h", "at"),
    ("dog", "d", "og"),
    ("sun", "s", "un"),
    ("run", "r", "un"),
    ("pig", "p", "ig"),
    ("hen", "h", "en"),
    ("fox", "f", "ox"),
    ("bus", "b", "us"),
    ("cup", "c", "up"),
    ("box", "b", "ox"),
    ("bug", "b", "ug"),
)

_MIRROR_PATTERNS: tuple[tuple[str, list[list[int]]], ...] = (
    (
        "小火箭",
        [
            [0, 0, 1],
            [0, 1, 1],
            [0, 1, 1],
            [1, 1, 1],
            [1, 0, 1],
        ],
    ),
    (
        "小蝴蝶",
        [
            [1, 1, 0],
            [1, 1, 1],
            [0, 1, 1],
            [1, 1, 1],
            [1, 0, 0],
        ],
    ),
    (
        "小城堡",
        [
            [1, 0, 1],
            [1, 1, 1],
            [0, 1, 1],
            [0, 1, 0],
            [0, 1, 1],
        ],
    ),
    (
        "小爱心",
        [
            [0, 1, 0],
            [1, 1, 1],
            [1, 1, 1],
            [0, 1, 1],
            [0, 0, 1],
        ],
    ),
)


def build_tracing_items() -> list[PrintableTracingItem]:
    """Return 0-20 numbers and A-Z letters for printable dashed tracing sheets."""
    items: list[PrintableTracingItem] = []
    for num in range(21):
        hint = _NUMBER_STROKES.get(num, f"先写十位 {num // 10}，再写个位 {num % 10}")
        items.append(PrintableTracingItem(kind="number", glyph=str(num), stroke_hint=hint))
    for upper, lower, icon_key, hint in _LETTER_ANCHORS:
        word = "ten" if icon_key == "num_10" else ("yellow" if icon_key == "color_yellow" else icon_key)
        items.append(
            PrintableTracingItem(
                kind="letter",
                glyph=upper,
                secondary_glyph=lower,
                stroke_hint=hint,
                vocab_word=word,
                icon_key=icon_key,
            )
        )
    return items


def build_spatial_items(
    *, difficulty: int, seed: int
) -> tuple[list[PrintableSpatialItem], list[PrintableAnswerItem]]:
    """Build CVC initial-sound fill-in, clock draw-hands, and mirror symmetry grid tasks."""
    rng = random.Random(seed + 409)
    items: list[PrintableSpatialItem] = []
    answers: list[PrintableAnswerItem] = []
    idx = 1

    cvc_choices = rng.sample(_CVC_INITIAL_POOL, 4)
    for word, initial, rime in cvc_choices:
        distractors = [c for c in ("b", "c", "d", "f", "h", "p", "r", "s", "t") if c != initial]
        options = [initial, *rng.sample(distractors, 2)]
        rng.shuffle(options)
        items.append(
            PrintableSpatialItem(
                kind="cvc_initial",
                prompt_zh="看图补首音：读一读，把缺少的首字母填进横线",
                payload={
                    "word": word,
                    "initial": initial,
                    "rime": rime,
                    "icon_key": word,
                    "options": options,
                },
            )
        )
        answers.append(
            PrintableAnswerItem(
                index=idx,
                section="spatial",
                label=f"CVC 首音 _ {rime}",
                answer=f"{initial}（{word}）",
                hint_zh="先慢读图片单词，听开头第一个音是什么",
            )
        )
        idx += 1

    hour_pool = list(range(1, 13))
    hours = rng.sample(hour_pool, 2 if difficulty <= 1 else 4)
    for h in hours:
        minute = 0 if difficulty <= 1 else rng.choice([0, 30])
        time_label = f"{h}:{minute:02d}"
        items.append(
            PrintableSpatialItem(
                kind="clock_draw",
                prompt_zh=f"在空白表盘画出 {time_label}（短针指小时，长针指分钟）",
                payload={"hour": h, "minute": minute, "time_label": time_label},
            )
        )
        answers.append(
            PrintableAnswerItem(
                index=idx,
                section="spatial",
                label=f"时钟画指针 {time_label}",
                answer=f"分针指 {'12' if minute == 0 else '6'}，时针指 {h}{' 与下一格中间' if minute == 30 else ''}",
                hint_zh="整点长针指 12，半点长针指 6",
            )
        )
        idx += 1

    patterns = rng.sample(_MIRROR_PATTERNS, 2)
    for title, left_grid in patterns:
        items.append(
            PrintableSpatialItem(
                kind="mirror_grid",
                prompt_zh=f"镜像对称补画：{title}（照着虚线左边，在右边涂出对称图案）",
                payload={"title": title, "rows": len(left_grid), "half_cols": len(left_grid[0]), "left_grid": left_grid},
            )
        )
        answers.append(
            PrintableAnswerItem(
                index=idx,
                section="spatial",
                label=f"对称画 · {title}",
                answer="右半边每行格子与左半边左右镜像翻转涂色",
                hint_zh="先数离中间虚线最近的一列，对称涂色最不容易错",
            )
        )
        idx += 1

    return items, answers

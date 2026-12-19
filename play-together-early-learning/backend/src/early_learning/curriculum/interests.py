"""Pure keyword matching from child.interests to math icons, worksheet themes & story heroes."""

from __future__ import annotations

from collections.abc import Sequence

from early_learning.curriculum.catalog import COUNTABLE_ICONS

_COUNTABLE_KEYS = frozenset(key for key, _ in COUNTABLE_ICONS)

_INTEREST_ICON_RULES: tuple[tuple[tuple[str, ...], str, str], ...] = (
    (("恐龙", "霸王龙", "三角龙", "dino", "dinosaur"), "dino", "小恐龙"),
    (("草莓", "水果", "berry", "strawberry"), "strawberry", "小草莓"),
    (("苹果", "apple"), "apple", "红苹果"),
    (("兔", "小白兔", "rabbit", "bunny"), "rabbit", "小兔子"),
    (("青蛙", "池塘", "frog"), "frog", "小青蛙"),
    (("鸭", "duck"), "duck", "小黄鸭"),
    (("车", "汽车", "挖土机", "火车", "car", "truck", "train"), "car", "小汽车"),
    (("星", "太空", "宇宙", "火箭", "月亮", "star", "space", "rocket"), "star", "小星星"),
)


def resolve_interest_icons(interests: Sequence[str] | None) -> list[str]:
    """Return matching COUNTABLE_ICONS keys derived from a child's interest tags."""
    if not interests:
        return []
    matched: list[str] = []
    for raw in interests:
        lower = raw.strip().lower()
        if not lower:
            continue
        for keywords, icon_key, _label in _INTEREST_ICON_RULES:
            if icon_key in _COUNTABLE_KEYS and any(kw in lower for kw in keywords):
                if icon_key not in matched:
                    matched.append(icon_key)
    return matched


def resolve_worksheet_theme(interests: Sequence[str] | None) -> tuple[str, str]:
    """Return (icon_key, label_zh) theme badge for a child's printable worksheet header."""
    if not interests:
        return "", ""
    for raw in interests:
        cleaned = raw.strip()
        lower = cleaned.lower()
        if not lower:
            continue
        for keywords, icon_key, label_zh in _INTEREST_ICON_RULES:
            if any(kw in lower for kw in keywords):
                return icon_key, label_zh
    return "star", interests[0].strip()[:12]

"""Pure domain contracts and sanitization helpers for Continue Learning resume pointers."""

from __future__ import annotations

import json
from typing import Literal

from pydantic import BaseModel, Field

StudioId = Literal[
    "math",
    "math_lab",
    "spatial_time",
    "toddler_play",
    "toddler_english",
    "phonics_lab",
    "forest_theater",
    "english",
    "vocab_wall",
    "storybook",
    "bedtime_nest",
    "drawing_book",
    "growth_album",
    "family_moments",
    "weekend_outing",
]

STUDIO_TITLES_ZH: dict[str, str] = {
    "math": "数学闯关屋",
    "math_lab": "数感实验室",
    "spatial_time": "空间与时间",
    "toddler_play": "宝宝数学角",
    "toddler_english": "宝宝磨耳朵",
    "phonics_lab": "自然拼读屋",
    "forest_theater": "森林小剧场",
    "english": "英语听音玩",
    "vocab_wall": "有声单词墙",
    "storybook": "短篇绘本屋",
    "bedtime_nest": "故事窝·晚安伴睡",
    "drawing_book": "神笔涂色板",
    "growth_album": "小脚印·成长册",
    "family_moments": "家庭时光·陪伴卡",
    "weekend_outing": "周末亲子·出游副驾驶",
}

ALLOWED_STUDIO_IDS: frozenset[str] = frozenset(STUDIO_TITLES_ZH.keys())

_ALLOWED_CURSOR_KEYS: frozenset[str] = frozenset(
    {
        "tab",
        "sub_mode",
        "difficulty",
        "book_id",
        "book_title",
        "page_idx",
        "total_pages",
        "language_mode",
        "sleep_minutes",
        "scenario_id",
        "scenario_title",
        "act_number",
        "total_acts",
        "phase",
        "collected_props",
        "completed_show_ids",
        "session_id",
        "step_idx",
        "total_steps",
        "completed",
        "category",
        "day_memory",
        "wish_title",
    }
)

MAX_CURSOR_JSON_BYTES = 2048


class ResumeState(BaseModel):
    """Resumable pointer describing where a child left off in a studio."""

    child_id: str
    studio: StudioId
    title_zh: str
    subtitle_zh: str = ""
    cursor: dict[str, object] = Field(default_factory=dict)
    updated_at: str


class ChildResumeBundle(BaseModel):
    """All resumable pointers for a child plus synced theater completions."""

    child_id: str
    latest: ResumeState | None = None
    by_studio: dict[str, ResumeState] = Field(default_factory=dict)
    theater_completed_shows: list[str] = Field(default_factory=list)


def default_studio_title(studio: str) -> str:
    """Return canonical Chinese display title for a studio."""
    return STUDIO_TITLES_ZH.get(studio, "启蒙工坊")


def sanitize_cursor(cursor: dict[str, object] | None) -> dict[str, object]:
    """Keep only allowlisted, size-bounded primitive cursor fields."""
    if not cursor:
        return {}
    cleaned: dict[str, object] = {}
    for key, value in cursor.items():
        if key not in _ALLOWED_CURSOR_KEYS:
            continue
        if isinstance(value, bool):
            cleaned[key] = value
        elif isinstance(value, int):
            cleaned[key] = max(0, min(value, 10_000))
        elif isinstance(value, str):
            trimmed = value.strip()
            if trimmed:
                cleaned[key] = trimmed[:120]
        elif isinstance(value, list) and key in ("collected_props", "completed_show_ids"):
            items: list[str] = []
            for item in value:
                if isinstance(item, str):
                    item_trimmed = item.strip()[:64]
                    if item_trimmed and item_trimmed not in items:
                        items.append(item_trimmed)
                if len(items) >= 24:
                    break
            cleaned[key] = items
    encoded = json.dumps(cleaned, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    if len(encoded) > MAX_CURSOR_JSON_BYTES:
        raise ValueError("学习进度数据超出大小限制")
    return cleaned


def extract_theater_completed_shows(by_studio: dict[str, ResumeState]) -> list[str]:
    """Extract synced Forest Theater completed show IDs from the theater resume state."""
    theater = by_studio.get("forest_theater")
    if theater is None:
        return []
    raw = theater.cursor.get("completed_show_ids")
    if not isinstance(raw, list):
        return []
    return [item for item in raw if isinstance(item, str) and item]


def merge_theater_completed_shows(
    existing_cursor: dict[str, object], incoming_cursor: dict[str, object]
) -> dict[str, object]:
    """Preserve union of completed Forest Theater show IDs across updates."""
    merged = dict(incoming_cursor)
    seen: list[str] = []
    for source in (existing_cursor.get("completed_show_ids"), incoming_cursor.get("completed_show_ids")):
        if isinstance(source, list):
            for item in source:
                if isinstance(item, str) and item and item not in seen:
                    seen.append(item)
    if seen:
        merged["completed_show_ids"] = seen[:24]
    return merged

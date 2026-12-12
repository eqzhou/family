"""Domain models and validation rules for Tiny Steps (小脚印) growth album."""

from __future__ import annotations

import re
from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

MilestoneCategory = Literal[
    "first_time",
    "quote",
    "body_growth",
    "outing",
    "proud_moment",
]

MILESTONE_CATEGORY_LABELS: dict[str, str] = {
    "first_time": "第一次突破",
    "quote": "童言暖语",
    "body_growth": "身高体重",
    "outing": "亲子出游",
    "proud_moment": "闪光时刻",
}

ALLOWED_MILESTONE_ICONS: frozenset[str] = frozenset(
    {
        "star",
        "trophy_crown",
        "dino",
        "bear",
        "rabbit",
        "frog",
        "kite",
        "apple",
        "strawberry",
        "studio_storybook",
        "studio_palette",
        "studio_clock",
        "cat",
        "duck",
        "lion",
        "bird",
    }
)

_ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

NonEmptyTitle = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]


def normalize_happened_date(raw: str | None, fallback: date) -> str:
    """Validate YYYY-MM-DD date string or fall back to today's app date."""
    if not raw or not raw.strip():
        return fallback.isoformat()
    cleaned = raw.strip()
    if not _ISO_DATE_RE.fullmatch(cleaned):
        raise ValueError("日期格式需为 YYYY-MM-DD")
    parsed = date.fromisoformat(cleaned)
    return parsed.isoformat()


class GrowthMilestone(BaseModel):
    """Parent-recorded child milestone, funny quote, outing, or body measurement."""

    id: str
    child_id: str
    category: MilestoneCategory
    title_zh: str
    note_zh: str = ""
    happened_date: str
    icon_key: str = "star"
    height_cm: float | None = None
    weight_kg: float | None = None
    created_at: str


class CreateMilestoneReq(BaseModel):
    """Payload for recording a new growth footprint."""

    category: MilestoneCategory = "proud_moment"
    title_zh: NonEmptyTitle
    note_zh: str = Field(default="", max_length=400)
    happened_date: str | None = Field(default=None, max_length=16)
    icon_key: str = Field(default="star", max_length=32)
    height_cm: float | None = Field(default=None, ge=30.0, le=210.0)
    weight_kg: float | None = Field(default=None, ge=2.0, le=120.0)


TimelineEntryKind = Literal[
    "milestone",
    "artwork",
    "storybook",
    "skill_badge",
    "wish_redeemed",
]


class TimelineEntry(BaseModel):
    """Unified chronological footprint in a child's growth scrapbook."""

    id: str
    kind: TimelineEntryKind
    occurred_date: str
    sort_ts: str
    title_zh: str
    subtitle_zh: str = ""
    badge_zh: str
    icon_key: str = "star"
    image_url: str | None = None
    spoken_text: str = ""
    spoken_lang: Literal["zh-CN", "en-US"] = "zh-CN"
    milestone_id: str | None = None
    book_id: str | None = None
    height_cm: float | None = None
    weight_kg: float | None = None


class BodyGrowthSnapshot(BaseModel):
    """Most recent recorded height/weight measurement for quick parent reference."""

    latest_height_cm: float | None = None
    latest_weight_kg: float | None = None
    recorded_date: str | None = None


class GrowthAlbumResponse(BaseModel):
    """Aggregated Tiny Steps growth album DTO for one child."""

    child_id: str
    child_name: str
    total_entries: int
    milestone_count: int
    artwork_count: int
    storybook_count: int
    mastered_skill_count: int
    body_growth: BodyGrowthSnapshot
    entries: list[TimelineEntry] = Field(default_factory=list)

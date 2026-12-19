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

MAX_MILESTONE_PHOTOS = 9

_ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_ISO_MONTH_RE = re.compile(r"^\d{4}-\d{2}$")

NonEmptyTitle = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]

NO_REFERENCE_BAND_NOTE_ZH = (
    "当前未内置本地权威儿保医学参考带，以下仅展示宝贝个人历史身高/体重变化趋势与环比增幅。"
    "如需百分位评估，请结合线下儿保医生或国家卫健委/WHO 官方曲线手册。"
)


def normalize_happened_date(raw: str | None, fallback: date) -> str:
    """Validate YYYY-MM-DD date string or fall back to today's app date."""
    if not raw or not raw.strip():
        return fallback.isoformat()
    cleaned = raw.strip()
    if not _ISO_DATE_RE.fullmatch(cleaned):
        raise ValueError("日期格式需为 YYYY-MM-DD")
    return date.fromisoformat(cleaned).isoformat()


def normalize_month_filter(raw: str | None) -> str:
    """Validate optional YYYY-MM month query parameter."""
    if not raw or not raw.strip():
        return ""
    cleaned = raw.strip()
    if not _ISO_MONTH_RE.fullmatch(cleaned):
        raise ValueError("月份格式需为 YYYY-MM")
    year_num = int(cleaned[:4])
    month_num = int(cleaned[5:7])
    if year_num < 1990 or year_num > 2100 or month_num < 1 or month_num > 12:
        raise ValueError("月份超出有效范围")
    return cleaned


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
    media_urls: list[str] = Field(default_factory=list)
    audio_url: str = ""
    location_zh: str = ""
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
    media_urls: list[str] = Field(default_factory=list, max_length=MAX_MILESTONE_PHOTOS)
    audio_url: str = Field(default="", max_length=120)
    location_zh: str = Field(default="", max_length=60)


class UpdateMilestoneReq(BaseModel):
    """Partial update payload for editing an existing growth milestone."""

    category: MilestoneCategory | None = None
    title_zh: NonEmptyTitle | None = None
    note_zh: str | None = Field(default=None, max_length=400)
    happened_date: str | None = Field(default=None, max_length=16)
    icon_key: str | None = Field(default=None, max_length=32)
    height_cm: float | None = Field(default=None, ge=30.0, le=210.0)
    weight_kg: float | None = Field(default=None, ge=2.0, le=120.0)
    media_urls: list[str] | None = Field(default=None, max_length=MAX_MILESTONE_PHOTOS)
    audio_url: str | None = Field(default=None, max_length=120)
    location_zh: str | None = Field(default=None, max_length=60)


TimelineEntryKind = Literal[
    "milestone",
    "artwork",
    "storybook",
    "skill_badge",
    "wish_redeemed",
    "family_moment",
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
    sketch_url: str | None = None
    media_urls: list[str] = Field(default_factory=list)
    audio_url: str | None = None
    location_zh: str = ""
    child_age_label_zh: str = ""
    companion_role: str = ""
    mood_tag: str = ""
    spoken_text: str = ""
    spoken_lang: Literal["zh-CN", "en-US"] = "zh-CN"
    milestone_id: str | None = None
    book_id: str | None = None
    is_bedtime: bool = False
    height_cm: float | None = None
    weight_kg: float | None = None


class BodyGrowthPoint(BaseModel):
    """One chronological height/weight record with delta vs the previous measurement."""

    milestone_id: str
    recorded_date: str
    age_label_zh: str = ""
    height_cm: float | None = None
    weight_kg: float | None = None
    height_delta_cm: float | None = None
    weight_delta_kg: float | None = None


class BodyGrowthSnapshot(BaseModel):
    """Personal height/weight snapshot and historical trend (no fabricated medical bands)."""

    latest_height_cm: float | None = None
    latest_weight_kg: float | None = None
    recorded_date: str | None = None
    has_reference_bands: bool = False
    reference_band_note_zh: str = NO_REFERENCE_BAND_NOTE_ZH
    history: list[BodyGrowthPoint] = Field(default_factory=list)


class GrowthMonthGroup(BaseModel):
    """Month summary bucket for timeline navigation and grouped printing."""

    month_key: str
    label_zh: str
    entry_count: int


class HighlightFamilyCheckin(BaseModel):
    """Read-only projection of a family_habit_checkins row worthy of the album timeline."""

    id: str
    habit_title_zh: str
    icon_key: str = "star"
    checkin_date: str
    note_zh: str = ""
    companion_role: str = "family"
    photo_url: str = ""
    mood_tag: str = ""
    created_at: str = ""


class GrowthAlbumResponse(BaseModel):
    """Aggregated Tiny Steps growth album DTO for one child."""

    child_id: str
    child_name: str
    birth_date: str = ""
    total_entries: int
    total_filtered_entries: int = 0
    milestone_count: int
    artwork_count: int
    storybook_count: int
    mastered_skill_count: int
    family_moment_count: int = 0
    offset: int = 0
    limit: int = 100
    has_more: bool = False
    months: list[GrowthMonthGroup] = Field(default_factory=list)
    body_growth: BodyGrowthSnapshot
    entries: list[TimelineEntry] = Field(default_factory=list)

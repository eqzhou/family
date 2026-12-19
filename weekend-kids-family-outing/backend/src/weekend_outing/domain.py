"""Domain contracts, presets, and validators for Weekend Outing (周末亲子)."""

from __future__ import annotations

import re
from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints, field_validator

SettingType = Literal["indoor", "outdoor", "mixed"]
OutingCategory = Literal["water_play", "park", "museum", "camping", "custom"]
OutingStatus = Literal["planned", "completed"]
GeneratedBy = Literal["manual", "ai", "offline_fallback"]
TimelineKind = Literal["travel", "activity", "meal", "nap", "buffer"]

MAX_OUTING_PHOTOS = 9
_ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")

NonEmptyShort = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
NonEmptyTitle = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80)]

CATEGORY_LABELS_ZH: dict[OutingCategory, str] = {
    "water_play": "玩水消暑",
    "park": "公园放电",
    "museum": "博物馆研学",
    "camping": "自然露营",
    "custom": "自由主题",
}


def validate_iso_date(raw: str | None, fallback: date) -> str:
    """Validate YYYY-MM-DD date string or fall back to provided date."""
    if not raw or not raw.strip():
        return fallback.isoformat()
    cleaned = raw.strip()
    if not _ISO_DATE_RE.fullmatch(cleaned):
        raise ValueError("日期格式需为 YYYY-MM-DD")
    return date.fromisoformat(cleaned).isoformat()


def dedupe_ids(raw_ids: list[str]) -> list[str]:
    """Strip blanks and deduplicate IDs while preserving original order."""
    out: list[str] = []
    seen: set[str] = set()
    for item in raw_ids:
        clean = item.strip()
        if clean and clean not in seen:
            seen.add(clean)
            out.append(clean)
    return out


class PackingItem(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    label_zh: str = Field(min_length=1, max_length=60)
    essential: bool = True
    checked: bool = False


class PackingTemplateItem(BaseModel):
    id: str = Field(min_length=1, max_length=64)
    label_zh: str = Field(min_length=1, max_length=60)
    essential: bool = True


class OutingPackingTemplate(BaseModel):
    id: str
    category: OutingCategory
    title_zh: str
    items: list[PackingTemplateItem] = Field(default_factory=list)
    is_builtin: bool = False
    created_at: str
    updated_at: str


class CreatePackingTemplateReq(BaseModel):
    category: OutingCategory = "custom"
    title_zh: NonEmptyShort
    items: list[PackingTemplateItem] = Field(default_factory=list, max_length=40)


class UpdatePackingTemplateReq(BaseModel):
    category: OutingCategory | None = None
    title_zh: NonEmptyShort | None = None
    items: list[PackingTemplateItem] | None = Field(default=None, max_length=40)


class OutingTimelineSlot(BaseModel):
    time_slot: str = Field(min_length=1, max_length=32)
    title_zh: str = Field(min_length=1, max_length=60)
    detail_zh: str = Field(default="", max_length=160)
    kind: TimelineKind = "activity"


class WeatherPlanOption(BaseModel):
    title_zh: str = Field(default="", max_length=80)
    summary_zh: str = Field(default="", max_length=240)
    timeline: list[OutingTimelineSlot] = Field(default_factory=list, max_length=16)


class BingoTaskItem(BaseModel):
    id: str = Field(min_length=1, max_length=48)
    task_zh: str = Field(min_length=1, max_length=80)
    hint_zh: str = Field(default="", max_length=100)
    skill_tag: str = Field(default="自然观察", max_length=24)
    done: bool = False


class OutingPlace(BaseModel):
    id: str
    name_zh: str
    setting_type: SettingType = "outdoor"
    rain_friendly: bool = False
    drive_minutes: int = Field(default=25, ge=0, le=480)
    stroller_friendly: bool = True
    nursing_room: bool = False
    min_age: float = Field(default=1.0, ge=0.0, le=15.0)
    max_age: float = Field(default=10.0, ge=0.0, le=18.0)
    reservation_tip_zh: str = ""
    visited_count: int = 0
    pitfall_notes_zh: str = ""
    tags: list[str] = Field(default_factory=list)
    created_at: str
    updated_at: str


class CreateOutingPlaceReq(BaseModel):
    name_zh: NonEmptyShort
    setting_type: SettingType = "outdoor"
    rain_friendly: bool = False
    drive_minutes: int = Field(default=25, ge=0, le=480)
    stroller_friendly: bool = True
    nursing_room: bool = False
    min_age: float = Field(default=1.0, ge=0.0, le=15.0)
    max_age: float = Field(default=10.0, ge=0.0, le=18.0)
    reservation_tip_zh: str = Field(default="", max_length=200)
    pitfall_notes_zh: str = Field(default="", max_length=300)
    tags: list[str] = Field(default_factory=list, max_length=10)

    @field_validator("max_age")
    @classmethod
    def check_age_range(cls, value: float, info: object) -> float:
        data = getattr(info, "data", {})
        min_age = data.get("min_age", 0.0)
        if isinstance(min_age, (int, float)) and value < min_age:
            raise ValueError("最大适龄不能小于最小适龄")
        return value


class UpdateOutingPlaceReq(BaseModel):
    name_zh: NonEmptyShort | None = None
    setting_type: SettingType | None = None
    rain_friendly: bool | None = None
    drive_minutes: int | None = Field(default=None, ge=0, le=480)
    stroller_friendly: bool | None = None
    nursing_room: bool | None = None
    min_age: float | None = Field(default=None, ge=0.0, le=15.0)
    max_age: float | None = Field(default=None, ge=0.0, le=18.0)
    reservation_tip_zh: str | None = Field(default=None, max_length=200)
    pitfall_notes_zh: str | None = Field(default=None, max_length=300)
    tags: list[str] | None = Field(default=None, max_length=10)


class OutingPlan(BaseModel):
    id: str
    title_zh: str
    planned_date: str
    place_id: str | None = None
    place_name_zh: str = ""
    category: OutingCategory = "park"
    participant_child_ids: list[str] = Field(default_factory=list)
    sunny_plan: WeatherPlanOption = Field(default_factory=WeatherPlanOption)
    rainy_plan: WeatherPlanOption = Field(default_factory=WeatherPlanOption)
    bingo_items: list[BingoTaskItem] = Field(default_factory=list)
    packing_items: list[PackingItem] = Field(default_factory=list)
    status: OutingStatus = "planned"
    generated_by: GeneratedBy = "manual"
    review_rating: int | None = Field(default=None, ge=1, le=5)
    review_notes_zh: str = ""
    review_quote_zh: str = ""
    review_photos: list[str] = Field(default_factory=list)
    bedtime_memory_seed_zh: str = ""
    completed_at: str | None = None
    created_at: str
    updated_at: str


class CreateOutingPlanReq(BaseModel):
    title_zh: NonEmptyTitle
    planned_date: str | None = Field(default=None, max_length=16)
    place_id: str | None = Field(default=None, max_length=64)
    place_name_zh: str = Field(default="", max_length=60)
    category: OutingCategory = "park"
    participant_child_ids: list[str] = Field(default_factory=list, max_length=12)
    sunny_plan: WeatherPlanOption = Field(default_factory=WeatherPlanOption)
    rainy_plan: WeatherPlanOption = Field(default_factory=WeatherPlanOption)
    bingo_items: list[BingoTaskItem] = Field(default_factory=list, max_length=12)
    packing_items: list[PackingItem] = Field(default_factory=list, max_length=40)
    template_id: str | None = Field(default=None, max_length=64)


class UpdateOutingPlanReq(BaseModel):
    title_zh: NonEmptyTitle | None = None
    planned_date: str | None = Field(default=None, max_length=16)
    place_id: str | None = Field(default=None, max_length=64)
    place_name_zh: str | None = Field(default=None, max_length=60)
    category: OutingCategory | None = None
    participant_child_ids: list[str] | None = Field(default=None, max_length=12)
    sunny_plan: WeatherPlanOption | None = None
    rainy_plan: WeatherPlanOption | None = None
    bingo_items: list[BingoTaskItem] | None = Field(default=None, max_length=12)
    packing_items: list[PackingItem] | None = Field(default=None, max_length=40)


class GenerateOutingPlanReq(BaseModel):
    title_zh: str = Field(default="", max_length=80)
    planned_date: str | None = Field(default=None, max_length=16)
    place_id: str | None = Field(default=None, max_length=64)
    category: OutingCategory = "park"
    participant_child_ids: list[str] = Field(default_factory=list, max_length=12)
    drive_limit_minutes: int = Field(default=45, ge=5, le=240)
    needs_stroller: bool = False
    notes_zh: str = Field(default="", max_length=200)
    template_id: str | None = Field(default=None, max_length=64)
    save: bool = True


class CompleteOutingPlanReq(BaseModel):
    review_rating: int = Field(default=5, ge=1, le=5)
    review_notes_zh: str = Field(default="", max_length=400)
    review_quote_zh: str = Field(default="", max_length=160)
    photo_urls: list[str] = Field(default_factory=list, max_length=MAX_OUTING_PHOTOS)
    participant_child_ids: list[str] | None = Field(default=None, max_length=12)


class OutingPlanCompleteResult(BaseModel):
    plan: OutingPlan
    already_completed: bool
    stars_awarded_by_child: dict[str, int] = Field(default_factory=dict)
    milestones_created: list[str] = Field(default_factory=list)
    habit_checkins_created: list[str] = Field(default_factory=list)
    bedtime_memory_seed_zh: str = ""


BUILTIN_PACKING_TEMPLATES: tuple[tuple[OutingCategory, str, tuple[tuple[str, bool], ...]], ...] = (
    (
        "water_play",
        "玩水消暑包",
        (
            ("换洗衣物 2 套 + 防水袋", True),
            ("速干大浴巾", True),
            ("儿童防晒霜与遮阳帽", True),
            ("防滑涉水鞋", True),
            ("温水壶与补充小零食", True),
            ("创可贴与防水手机袋", False),
        ),
    ),
    (
        "park",
        "公园放电野餐包",
        (
            ("防潮野餐垫", True),
            ("温水壶与水果盒", True),
            ("湿巾纸巾与垃圾袋", True),
            ("防蚊贴与止痒膏", True),
            ("备用上衣与汗巾", True),
            ("放大镜与自然收集袋", False),
        ),
    ),
    (
        "museum",
        "博物馆研学包",
        (
            ("预约码与证件备查", True),
            ("轻便外套（展馆空调偏凉）", True),
            ("防洒水壶与安静小饼干", True),
            ("纸质寻宝卡与彩色铅笔", True),
            ("小推车或轻便背带", False),
            ("消毒湿巾", True),
        ),
    ),
    (
        "camping",
        "自然露营包",
        (
            ("天幕/帐篷与地钉", True),
            ("保温壶与餐具", True),
            ("早晚保暖薄外套", True),
            ("急救包（碘伏/创可贴/防蚊）", True),
            ("手电筒或营地小灯", True),
            ("绘本或户外桌游", False),
        ),
    ),
)

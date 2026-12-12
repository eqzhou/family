"""Domain contracts and presets for Family Moments (家庭时光) companionship habits."""

from __future__ import annotations

from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints

DEFAULT_FAMILY_HABITS: tuple[tuple[str, str, str, int], ...] = (
    ("亲子共读 10 分钟", "一起翻一本绘本或听一段晚安故事", "studio_storybook", 2),
    ("户外跑跳晒太阳", "散步、拍球或观察路边的花草小虫", "frog", 2),
    ("自己收拾小玩具", "玩完把积木和画笔送回收纳篮", "bear", 1),
    ("睡前聊聊开心事", "和爸妈分享今天最开心的一件小事", "star", 1),
)

ALLOWED_HABIT_ICONS: frozenset[str] = frozenset(
    {
        "star",
        "studio_storybook",
        "studio_palette",
        "studio_clock",
        "frog",
        "bear",
        "rabbit",
        "dino",
        "apple",
        "strawberry",
        "kite",
        "cat",
        "duck",
        "lion",
        "bird",
        "trophy_crown",
    }
)

WEEKDAY_NAMES_ZH: tuple[str, ...] = ("周一", "周二", "周三", "周四", "周五", "周六", "周日")

NonEmptyHabitTitle = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=48)
]


class FamilyHabitItem(BaseModel):
    """Single family companionship habit with today's check-in state."""

    id: str
    child_id: str
    title_zh: str
    subtitle_zh: str = ""
    icon_key: str = "star"
    reward_stars: int = Field(default=1, ge=1, le=3)
    checked_today: bool = False
    today_note_zh: str = ""


class CreateHabitReq(BaseModel):
    """Payload for adding a custom household companionship habit."""

    title_zh: NonEmptyHabitTitle
    subtitle_zh: str = Field(default="", max_length=80)
    icon_key: str = Field(default="star", max_length=32)
    reward_stars: int = Field(default=1, ge=1, le=3)


class CheckinHabitReq(BaseModel):
    """Payload for checking off a habit today with an optional warm family note."""

    habit_id: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)]
    note_zh: str = Field(default="", max_length=120)


class DailyCompanionCell(BaseModel):
    """One day's check-in footprint in the 7-day family companionship strip."""

    date_iso: str
    weekday_zh: str
    checked_count: int = 0
    active: bool = False


class FamilyMomentsOverview(BaseModel):
    """Complete snapshot of today's family habits and 7-day companionship rhythm."""

    child_id: str
    child_name: str
    today_iso: str
    today_checked_count: int
    total_habits: int
    streak_days: int
    week_checkins_total: int
    week_calendar: list[DailyCompanionCell] = Field(default_factory=list)
    habits: list[FamilyHabitItem] = Field(default_factory=list)


class CheckinHabitResult(BaseModel):
    """Idempotent result of checking off a family companionship habit."""

    checked: bool
    already_checked: bool
    stars_earned: int
    overview: FamilyMomentsOverview

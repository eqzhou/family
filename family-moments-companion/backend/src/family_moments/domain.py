"""Domain contracts and presets for Family Moments (家庭时光) companionship habits."""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

HabitCategory = Literal[
    "companion", "reading", "outdoor", "self_care", "chore", "sleep", "social"
]
HabitTimeOfDay = Literal["any", "morning", "after_school", "bedtime"]
HabitScheduleRule = Literal["daily", "weekdays", "weekends", "weekly_3", "weekly_5"]
CompanionRole = Literal["family", "mom", "dad", "grandparents"]
MoodTag = Literal["", "happy", "proud", "calm", "giggly", "brave", "cozy"]

# (title, subtitle, icon_key, reward_stars, category, time_of_day, schedule_rule)
DEFAULT_FAMILY_HABITS: tuple[tuple[str, str, str, int, HabitCategory, HabitTimeOfDay, HabitScheduleRule], ...] = (
    ("亲子共读 10 分钟", "一起翻一本绘本或听一段晚安故事", "studio_storybook", 2, "reading", "bedtime", "daily"),
    ("户外跑跳晒太阳", "散步、拍球或观察路边的花草小虫", "frog", 2, "outdoor", "after_school", "daily"),
    ("自己收拾小玩具", "玩完把积木和画笔送回收纳篮", "bear", 1, "chore", "after_school", "daily"),
    ("睡前聊聊开心事", "和爸妈分享今天最开心的一件小事", "star", 1, "sleep", "bedtime", "daily"),
)

ALLOWED_HABIT_ICONS: frozenset[str] = frozenset(
    {
        "star", "studio_storybook", "studio_palette", "studio_clock", "frog", "bear",
        "rabbit", "dino", "apple", "strawberry", "kite", "cat", "duck", "lion",
        "bird", "trophy_crown",
    }
)

WEEKDAY_NAMES_ZH: tuple[str, ...] = ("周一", "周二", "周三", "周四", "周五", "周六", "周日")

NonEmptyHabitTitle = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=48)
]


class HabitTemplateItem(BaseModel):
    """Age-graded habit template parents can add in one click."""

    id: str
    age_band_zh: str
    title_zh: str
    subtitle_zh: str
    icon_key: str
    reward_stars: int = Field(ge=1, le=3)
    category: HabitCategory
    time_of_day: HabitTimeOfDay
    schedule_rule: HabitScheduleRule


AGE_HABIT_TEMPLATES: tuple[HabitTemplateItem, ...] = (
    HabitTemplateItem(
        id="tpl_toddler_brush",
        age_band_zh="2–4 岁",
        title_zh="早晚乖乖刷牙洗脸",
        subtitle_zh="跟着儿歌把小牙齿刷得亮晶晶",
        icon_key="apple",
        reward_stars=1,
        category="self_care",
        time_of_day="morning",
        schedule_rule="daily",
    ),
    HabitTemplateItem(
        id="tpl_toddler_toys",
        age_band_zh="2–4 岁",
        title_zh="和玩偶说晚安入篮",
        subtitle_zh="把积木和绘本送回它们的小家",
        icon_key="bear",
        reward_stars=1,
        category="chore",
        time_of_day="bedtime",
        schedule_rule="daily",
    ),
    HabitTemplateItem(
        id="tpl_toddler_walk",
        age_band_zh="2–4 岁",
        title_zh="小区寻宝散步 20 分钟",
        subtitle_zh="认识树叶颜色、听小鸟唱歌",
        icon_key="frog",
        reward_stars=2,
        category="outdoor",
        time_of_day="after_school",
        schedule_rule="daily",
    ),
    HabitTemplateItem(
        id="tpl_preschool_read",
        age_band_zh="4–6 岁",
        title_zh="指读绘本讲小故事",
        subtitle_zh="爸妈读一页，宝贝看图编一页",
        icon_key="studio_storybook",
        reward_stars=2,
        category="reading",
        time_of_day="bedtime",
        schedule_rule="daily",
    ),
    HabitTemplateItem(
        id="tpl_preschool_help",
        age_band_zh="4–6 岁",
        title_zh="餐桌小帮手摆碗筷",
        subtitle_zh="数一数家里有几人，一起准备开饭",
        icon_key="strawberry",
        reward_stars=1,
        category="chore",
        time_of_day="after_school",
        schedule_rule="weekdays",
    ),
    HabitTemplateItem(
        id="tpl_preschool_draw",
        age_band_zh="4–6 岁",
        title_zh="周末自由手工涂鸦",
        subtitle_zh="用彩笔记录一周最喜欢的瞬间",
        icon_key="studio_palette",
        reward_stars=2,
        category="companion",
        time_of_day="any",
        schedule_rule="weekends",
    ),
    HabitTemplateItem(
        id="tpl_kinder_call",
        age_band_zh="6+ 岁",
        title_zh="给爷爷奶奶分享见闻",
        subtitle_zh="每周聊聊新学会的小本领",
        icon_key="bird",
        reward_stars=1,
        category="social",
        time_of_day="any",
        schedule_rule="weekly_3",
    ),
    HabitTemplateItem(
        id="tpl_kinder_sport",
        age_band_zh="6+ 岁",
        title_zh="跳绳拍球户外运动",
        subtitle_zh="尽情出汗，锻炼协调与专注力",
        icon_key="kite",
        reward_stars=2,
        category="outdoor",
        time_of_day="after_school",
        schedule_rule="weekly_5",
    ),
)


class FamilyHabitItem(BaseModel):
    """Single family companionship habit with today/yesterday check-in state."""

    id: str
    child_id: str
    title_zh: str
    subtitle_zh: str = ""
    icon_key: str = "star"
    reward_stars: int = Field(default=1, ge=1, le=3)
    category: HabitCategory = "companion"
    time_of_day: HabitTimeOfDay = "any"
    schedule_rule: HabitScheduleRule = "daily"
    is_active: bool = True
    sort_order: int = 0
    scheduled_today: bool = True
    week_done_count: int = 0
    week_target_count: int = 7
    checked_today: bool = False
    today_note_zh: str = ""
    today_companion_role: CompanionRole = "family"
    today_photo_url: str = ""
    today_mood_tag: str = ""
    yesterday_checked: bool = False
    yesterday_note_zh: str = ""
    yesterday_companion_role: CompanionRole = "family"
    yesterday_photo_url: str = ""
    yesterday_mood_tag: str = ""


class CreateHabitReq(BaseModel):
    """Payload for adding a custom household companionship habit."""

    title_zh: NonEmptyHabitTitle
    subtitle_zh: str = Field(default="", max_length=80)
    icon_key: str = Field(default="star", max_length=32)
    reward_stars: int = Field(default=1, ge=1, le=3)
    category: HabitCategory = "companion"
    time_of_day: HabitTimeOfDay = "any"
    schedule_rule: HabitScheduleRule = "daily"
    sort_order: int | None = Field(default=None, ge=0, le=999)


class UpdateHabitReq(BaseModel):
    """Partial update payload for editing an existing habit."""

    title_zh: NonEmptyHabitTitle | None = None
    subtitle_zh: str | None = Field(default=None, max_length=80)
    icon_key: str | None = Field(default=None, max_length=32)
    reward_stars: int | None = Field(default=None, ge=1, le=3)
    category: HabitCategory | None = None
    time_of_day: HabitTimeOfDay | None = None
    schedule_rule: HabitScheduleRule | None = None
    sort_order: int | None = Field(default=None, ge=0, le=999)


class ReorderHabitsReq(BaseModel):
    """Ordered list of active habit IDs to persist sort_order."""

    ordered_ids: list[str] = Field(min_length=1, max_length=24)


class CheckinHabitReq(BaseModel):
    """Payload for checking off a habit today (or backfilling yesterday within 24h)."""

    habit_id: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)]
    note_zh: str = Field(default="", max_length=120)
    clear_note: bool = False
    checkin_date: str | None = Field(default=None, max_length=16)
    companion_role: CompanionRole | None = None
    photo_url: str | None = Field(default=None, max_length=120)
    mood_tag: MoodTag = ""
    sync_to_growth_album: bool = False


class BatchCheckinTarget(BaseModel):
    """One child + habit target inside a collaborative multi-child check-in."""

    child_id: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)]
    habit_id: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)]
    photo_url: str = Field(default="", max_length=120)


class BatchCheckinReq(BaseModel):
    """Atomic multi-child collaborative check-in payload."""

    targets: list[BatchCheckinTarget] = Field(min_length=1, max_length=12)
    note_zh: str = Field(default="", max_length=120)
    companion_role: CompanionRole = "family"
    mood_tag: MoodTag = ""
    checkin_date: str | None = Field(default=None, max_length=16)
    sync_to_growth_album: bool = False


class BatchCheckinItemResult(BaseModel):
    child_id: str
    habit_id: str
    already_checked: bool
    stars_earned: int


class BatchCheckinResult(BaseModel):
    items: list[BatchCheckinItemResult]
    total_stars_earned: int


class DailyCompanionCell(BaseModel):
    """One day's check-in footprint in the 7-day family companionship strip."""

    date_iso: str
    weekday_zh: str
    checked_count: int = 0
    active: bool = False


class FamilyBadgeItem(BaseModel):
    """Milestone badge for 7/21/30-day family companionship streak."""

    days: int
    title_zh: str
    unlocked: bool
    progress: int


class FamilyWeeklyGoal(BaseModel):
    """Shared household weekly companionship progress across all children."""

    week_start: str
    week_end: str
    target_checkins: int
    current_checkins: int
    completed: bool
    child_contributions: dict[str, int] = Field(default_factory=dict)


class FamilyHistoryEntry(BaseModel):
    """One memory item in the monthly companion wall waterfall."""

    id: str
    habit_id: str
    habit_title_zh: str
    icon_key: str
    category: str
    checkin_date: str
    note_zh: str = ""
    companion_role: CompanionRole = "family"
    photo_url: str = ""
    mood_tag: str = ""
    stars_awarded: int = 0
    created_at: str = ""


class FamilyHistoryDaySummary(BaseModel):
    date_iso: str
    checked_count: int
    has_photo: bool = False


class FamilyHistoryResponse(BaseModel):
    child_id: str
    month: str
    total_checkins: int
    days: list[FamilyHistoryDaySummary] = Field(default_factory=list)
    entries: list[FamilyHistoryEntry] = Field(default_factory=list)


class FamilyMomentsOverview(BaseModel):
    """Complete snapshot of today's family habits, streaks, badges, and weekly goal."""

    child_id: str
    child_name: str
    today_iso: str
    yesterday_iso: str = ""
    today_checked_count: int
    total_habits: int
    streak_days: int
    week_checkins_total: int
    week_calendar: list[DailyCompanionCell] = Field(default_factory=list)
    habits: list[FamilyHabitItem] = Field(default_factory=list)
    archived_habits: list[FamilyHabitItem] = Field(default_factory=list)
    badges: list[FamilyBadgeItem] = Field(default_factory=list)
    weekly_goal: FamilyWeeklyGoal | None = None
    habit_templates: list[HabitTemplateItem] = Field(default_factory=list)


class CheckinHabitResult(BaseModel):
    """Idempotent result of checking off a family companionship habit."""

    checked: bool
    already_checked: bool
    stars_earned: int
    overview: FamilyMomentsOverview


class RevokeCheckinResult(BaseModel):
    """Idempotent atomic reversal result for undoing a same-day misclick check-in."""

    revoked: bool
    already_revoked: bool
    stars_reverted: int
    overview: FamilyMomentsOverview

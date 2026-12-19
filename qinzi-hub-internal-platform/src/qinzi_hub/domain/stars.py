"""Pure domain contracts and child-friendly rules for the Star Jar & Family Wish system."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

StarSource = Literal[
    "mission_step",
    "mission_complete",
    "math_lab",
    "phonics_lab",
    "spatial_time",
    "toddler_play",
    "toddler_english",
    "vocab_wall",
    "forest_theater",
    "storybook_read",
    "storybook_create",
    "bedtime_read",
    "bedtime_create",
    "drawing_create",
    "growth_milestone",
    "family_habit",
    "weekend_outing",
    "parent_bonus",
    "printable_worksheet",
    "daily_plan_bonus",
    "sibling_coplay",
    "starter_backfill",
    "wish_redeem",
]

ClientAwardSource = Literal[
    "math_lab",
    "phonics_lab",
    "spatial_time",
    "toddler_play",
    "toddler_english",
    "vocab_wall",
    "storybook_read",
    "bedtime_read",
]

CLIENT_AWARD_SOURCES: frozenset[str] = frozenset(
    {
        "math_lab",
        "phonics_lab",
        "spatial_time",
        "toddler_play",
        "toddler_english",
        "vocab_wall",
        "storybook_read",
        "bedtime_read",
    }
)

# Gentle daily soft caps per child per client-reported source to discourage mindless tapping
DAILY_SOURCE_CAPS: dict[str, int] = {
    "math_lab": 15,
    "phonics_lab": 15,
    "spatial_time": 15,
    "toddler_play": 15,
    "toddler_english": 15,
    "vocab_wall": 10,
    "storybook_read": 6,
    "bedtime_read": 6,
    "printable_worksheet": 6,
    "sibling_coplay": 6,
}

MAX_CLIENT_DELTA_BY_SOURCE: dict[str, int] = {
    "math_lab": 1,
    "phonics_lab": 1,
    "spatial_time": 1,
    "toddler_play": 1,
    "toddler_english": 1,
    "vocab_wall": 1,
    "storybook_read": 2,
    "bedtime_read": 2,
    "printable_worksheet": 3,
    "sibling_coplay": 1,
}

DEFAULT_WISH_TEMPLATES: tuple[tuple[str, str, int], ...] = (
    ("睡前多听一个故事", "studio_storybook", 10),
    ("和爸妈画一幅魔法画", "studio_palette", 15),
    ("周末公园小探险", "frog", 30),
)

ALLOWED_WISH_ICONS: frozenset[str] = frozenset(
    {
        "star",
        "studio_storybook",
        "studio_palette",
        "frog",
        "bear",
        "dino",
        "strawberry",
        "kite",
        "apple",
        "cat",
        "duck",
        "lion",
    }
)

_JAR_STAGES: tuple[tuple[int, int, str], ...] = (
    (1, 10, "小小星光芽"),
    (2, 30, "闪烁星星罐"),
    (3, 60, "彩虹星河瓶"),
    (4, 100, "月亮魔法灯"),
)


class StarEvent(BaseModel):
    """Append-only ledger event for earned stars or parent-redeemed wishes."""

    id: str
    child_id: str
    delta: int
    source: str
    source_key: str | None = None
    reason_zh: str
    event_date: str
    created_at: str


class StarWish(BaseModel):
    """Parent-configured real-life family wish redeemable with available stars."""

    id: str
    child_id: str
    title_zh: str
    icon_key: str = "star"
    cost_stars: int = Field(ge=1)
    redeemed_count: int = Field(default=0, ge=0)
    is_active: bool = True
    ready_to_redeem: bool = False
    created_at: str
    updated_at: str


class StarJarStage(BaseModel):
    """Visual milestone stage computed purely from lifetime total earned stars."""

    level: int
    title_zh: str
    current_in_stage: int
    stage_target: int
    next_milestone: int


class ChildStarSummary(BaseModel):
    """Aggregated star balance and motivation snapshot for one child."""

    child_id: str
    total_earned: int = 0
    total_spent: int = 0
    available_stars: int = 0
    today_earned: int = 0
    jar_stage: StarJarStage
    next_wish: StarWish | None = None
    recent_events: list[StarEvent] = Field(default_factory=list)


class StarAwardResult(BaseModel):
    """Outcome of recording a star award, including idempotency and cap feedback."""

    awarded: bool
    delta_applied: int
    capped: bool = False
    duplicate: bool = False
    summary: ChildStarSummary


def compute_star_jar_stage(total_earned: int) -> StarJarStage:
    """Map lifetime earned stars to an encouraging, non-punishing jar stage."""
    safe_total = max(0, total_earned)
    prev_floor = 0
    for level, ceiling, title_zh in _JAR_STAGES:
        if safe_total < ceiling:
            return StarJarStage(
                level=level,
                title_zh=title_zh,
                current_in_stage=safe_total - prev_floor,
                stage_target=ceiling - prev_floor,
                next_milestone=ceiling,
            )
        prev_floor = ceiling
    extra_tier = (safe_total - 100) // 50
    floor = 100 + extra_tier * 50
    ceiling = floor + 50
    return StarJarStage(
        level=5 + extra_tier,
        title_zh="星空探险家",
        current_in_stage=safe_total - floor,
        stage_target=50,
        next_milestone=ceiling,
    )


def compute_capped_delta(
    requested_delta: int,
    *,
    source: str,
    today_source_earned: int,
    apply_daily_cap: bool,
) -> tuple[int, bool]:
    """Clamp requested positive stars against per-source single-award and daily soft caps."""
    if requested_delta <= 0:
        return 0, False
    delta = requested_delta
    if apply_daily_cap:
        max_single = MAX_CLIENT_DELTA_BY_SOURCE.get(source, 1)
        delta = min(delta, max_single)
        daily_cap = DAILY_SOURCE_CAPS.get(source)
        if daily_cap is not None:
            remaining = max(0, daily_cap - max(0, today_source_earned))
            if remaining <= 0:
                return 0, True
            if delta > remaining:
                return remaining, True
    return delta, False


def pick_next_wish(wishes: list[StarWish], available_stars: int) -> StarWish | None:
    """Prioritize the highest-value affordable wish, else the nearest upcoming wish."""
    active = [w for w in wishes if w.is_active]
    if not active:
        return None
    active.sort(key=lambda w: (w.cost_stars, w.created_at))
    affordable = [w for w in active if w.cost_stars <= available_stars]
    if affordable:
        return affordable[-1].model_copy(update={"ready_to_redeem": True})
    return active[0].model_copy(update={"ready_to_redeem": False})


def build_star_summary(
    *,
    child_id: str,
    total_earned: int,
    total_spent: int,
    today_earned: int,
    wishes: list[StarWish],
    recent_events: list[StarEvent],
) -> ChildStarSummary:
    """Build a consistent ChildStarSummary from ledger aggregates."""
    earned = max(0, total_earned)
    spent = max(0, total_spent)
    available = max(0, earned - spent)
    return ChildStarSummary(
        child_id=child_id,
        total_earned=earned,
        total_spent=spent,
        available_stars=available,
        today_earned=max(0, today_earned),
        jar_stage=compute_star_jar_stage(earned),
        next_wish=pick_next_wish(wishes, available),
        recent_events=recent_events,
    )


def compute_starter_backfill_stars(
    *, mastered_skills: int, storybook_count: int, sticker_count: int
) -> tuple[int, str]:
    """Compute one-time starter stars from historical achievements."""
    skills = max(0, mastered_skills)
    books = max(0, storybook_count)
    stickers = max(0, sticker_count)
    total = skills * 2 + books * 3 + stickers * 3
    if total <= 0:
        return 0, ""
    parts: list[str] = []
    if skills:
        parts.append(f"{skills}项技能")
    if books:
        parts.append(f"{books}本绘本")
    if stickers:
        parts.append(f"{stickers}幅画作")
    return total, f"历史成长启动星星（{' · '.join(parts)}）"

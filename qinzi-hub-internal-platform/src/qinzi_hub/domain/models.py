"""Domain contracts shared across Family AI applications."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from typing import Literal

from pydantic import BaseModel, Field

AgeInteractionMode = Literal["explorer", "director"]
SubjectDomain = Literal["math", "english", "ai_literacy"]
ModelTier = Literal["fast", "reasoning"]


class ChildProfile(BaseModel):
    """Profile for each child in the family."""

    id: str
    display_name: str
    age_years: float
    mode: AgeInteractionMode
    avatar_emoji: str
    interests: list[str] = Field(default_factory=list)
    math_stage: Literal["M0", "M1", "M2", "M3"] = "M0"
    english_stage: Literal["E0", "E1", "E2", "E3"] = "E0"
    daily_limit_seconds: int = 0
    birth_date: str = ""
    gender: str = ""
    hidden_studios: list[str] = Field(default_factory=list)
    bedtime_hour: int = 21


class MasteryRecord(BaseModel):
    """Mastery state for a specific curriculum skill or word."""

    child_id: str
    domain: SubjectDomain
    skill_id: str
    level: int = Field(default=0, ge=0, le=3)
    streak: int = 0
    wrong_streak: int = 0
    listen_count: int = 0
    total_attempts: int = 0
    correct_attempts: int = 0
    needs_review: bool = False
    last_practiced: str | None = None


class LearningAttempt(BaseModel):
    """Single answer or activity completion event."""

    child_id: str
    domain: SubjectDomain
    skill_id: str
    correct: bool
    attempt_number: int = Field(default=1, ge=1)
    detail_note: str = ""


class SessionStats(BaseModel):
    """Daily screen-time and completion tracking for a child."""

    child_id: str
    session_date: date
    elapsed_seconds: int = 0
    bonus_seconds: int = 0
    completed_missions: int = 0


class TimeGateState(BaseModel):
    """Result of evaluating the eye-care time gate with gentle wind-down transition."""

    locked: bool
    elapsed_seconds: int
    effective_limit_seconds: int
    remaining_seconds: int
    message: str

    @property
    def is_wind_down(self) -> bool:
        return not self.locked and self.effective_limit_seconds > 0 and 0 < self.remaining_seconds <= 120


class EarnedSticker(BaseModel):
    """Artwork created in the AI Storybook Drawing Studio."""

    id: str
    child_id: str
    english_phrase: str
    icon_key: str
    color_hex: str
    quantity: int = 1
    image_url: str | None = None
    sketch_url: str | None = None
    audio_url: str | None = None
    model_used: str = ""
    created_at: str


class IllustratedStoryPage(BaseModel):
    """Single illustrated page in a short picture-book story."""

    page_number: int
    english_text: str
    chinese_caption: str
    highlight_words: list[str] = Field(default_factory=list)
    scene_illustration_en: str = ""
    parent_prompt_zh: str = ""
    image_url: str | None = None


class IllustratedStorybook(BaseModel):
    """Complete multi-page AI picture-book story persisted on the family bookshelf."""

    id: str
    child_id: str
    title_en: str
    title_zh: str
    protagonist: str
    theme: str
    status: Literal["illustrating", "ready", "partial"] = "ready"
    partial_reason: str = ""
    split_reason_zh: str = ""
    character_bible_en: str = ""
    setting_en: str = ""
    art_style_en: str = ""
    art_style_key: str = "watercolor"
    story_idea_zh: str = ""
    review_questions: list[str] = Field(default_factory=list)
    is_favorite: bool = False
    is_read: bool = False
    sequel_of_id: str = ""
    episode_number: int = 1
    pages: list[IllustratedStoryPage]
    model_used: str = ""
    created_at: str


class ParentReport(BaseModel):
    """30-second daily battle report and dinner-table prompts for parents."""

    child_id: str
    report_date: str
    summary_headline: str
    strengths: list[str]
    focus_points: list[str]
    dinner_table_prompts: list[str]
    practiced_skills: list[str] = Field(default_factory=list)
    struggled_skills: list[str] = Field(default_factory=list)
    english_words: list[str] = Field(default_factory=list)
    track_summaries: list[str] = Field(default_factory=list)


class MaskedSlotSummary(BaseModel):
    """Safe masked representation of an API key slot for UI display."""

    slot_label: str
    masked_key: str
    base_url: str
    active: bool = False


class BudgetSummary(BaseModel):
    """Daily LLM cost and key availability status."""

    configured_slots: list[MaskedSlotSummary]
    total_cost_usd: float
    budget_limit_usd: float
    over_budget: bool
    call_count: int
    ai_live: bool


@dataclass(frozen=True, slots=True)
class CostRecord:
    """Single immutable API usage record."""

    model: str
    input_tokens: int
    output_tokens: int
    cost_usd: float


@dataclass(frozen=True, slots=True)
class CostTracker:
    """Immutable daily usage tracker (budget_limit_usd <= 0 means unlimited)."""

    budget_limit_usd: float = 0.0
    records: tuple[CostRecord, ...] = ()

    def add(self, record: CostRecord) -> CostTracker:
        return CostTracker(
            budget_limit_usd=self.budget_limit_usd,
            records=(*self.records, record),
        )

    @property
    def total_cost_usd(self) -> float:
        return round(sum(r.cost_usd for r in self.records), 6)

    @property
    def over_budget(self) -> bool:
        return self.budget_limit_usd > 0 and self.total_cost_usd >= self.budget_limit_usd

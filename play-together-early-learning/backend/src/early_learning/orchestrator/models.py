"""DTO contracts for orchestrated daily learning sessions and printable A4 sheets."""

from __future__ import annotations

from typing import Literal

from early_learning.english_engine.director_cards import DirectorCard
from early_learning.english_engine.generator import EnglishActivity
from early_learning.english_engine.vocabulary import VocabCardDTO
from early_learning.math_engine.models import BuggyRobotProblem, MathProblem
from pydantic import BaseModel, Field
from qinzi_hub.domain.models import (
    AgeInteractionMode,
    BudgetSummary,
    ChildProfile,
    EarnedSticker,
    MasteryRecord,
    ParentReport,
    TimeGateState,
)
from qinzi_hub.domain.progress import ResumeState
from qinzi_hub.domain.spaced_repetition import ReviewQueueSummary
from qinzi_hub.domain.stars import ChildStarSummary, StarWish


class InvalidDirectorOutcome(ValueError):
    """The parent must explicitly mark the card done or skipped."""


class TimeGateLockedError(Exception):
    """Raised when a child's 15-minute eye-rest gate is locked."""

    def __init__(self, gate: TimeGateState) -> None:
        super().__init__(gate.message)
        self.gate = gate


class MissionStep(BaseModel):
    """Single polymorphic step inside a Sister Explorer or Brother Director session."""

    step_id: str
    index: int
    kind: Literal["math", "buggy_robot", "english", "director_card"]
    completed: bool = False
    outcome: Literal["correct", "skipped", "guided"] | None = None
    attempt_count: int = Field(default=0, ge=0, le=3)
    math_problem: MathProblem | None = None
    buggy_robot: BuggyRobotProblem | None = None
    english_activity: EnglishActivity | None = None
    director_card: DirectorCard | None = None


TrainingTrack = Literal["math", "english", "storybook", "mixed"]


class MissionSession(BaseModel):
    """Active learning session state returned to the frontend."""

    session_id: str
    child_id: str
    child_name: str
    mode: AgeInteractionMode
    track: TrainingTrack = "mixed"
    math_stage: str
    english_stage: str
    steps: list[MissionStep]
    time_gate: TimeGateState
    current_step_idx: int = 0
    resumed: bool = False


class StepSubmissionResult(BaseModel):
    """Feedback after submitting an answer or completing a step."""

    correct: bool
    step_completed: bool
    session_completed: bool
    coach_feedback_zh: str
    spoken_english_replay: str = ""
    updated_mastery: MasteryRecord | None = None
    parent_report: ParentReport | None = None
    stars_earned: int = 0


class PrintableMathItem(BaseModel):
    prompt_zh: str
    equation_display: str
    icon_key: str
    count_a: int
    count_b: int = 0


PrintableSubject = Literal["both", "math", "english"]


class PrintableAnswerItem(BaseModel):
    index: int
    section: Literal["math", "english"]
    label: str
    answer: str
    hint_zh: str


class PrintableWorksheetDTO(BaseModel):
    """Structured A4 worksheet data rendered cleanly with CSS @media print."""

    child_name: str
    age_years: float
    generated_date: str
    math_stage: str
    english_stage: str
    seed: int
    subject: PrintableSubject
    answer_key: list[PrintableAnswerItem]
    math_items: list[PrintableMathItem]
    english_items: list[VocabCardDTO]
    offline_game_tip_zh: str


class BootstrapDTO(BaseModel):
    children: list[ChildProfile]
    time_gates: dict[str, TimeGateState]
    review_queues: dict[str, ReviewQueueSummary] = Field(default_factory=dict)
    star_summaries: dict[str, ChildStarSummary] = Field(default_factory=dict)
    resume_states: dict[str, ResumeState | None] = Field(default_factory=dict)
    budget: BudgetSummary


class ParentDashboardDTO(BaseModel):
    children: list[ChildProfile]
    time_gates: dict[str, TimeGateState]
    mastery_by_child: dict[str, list[MasteryRecord]]
    review_queues: dict[str, ReviewQueueSummary] = Field(default_factory=dict)
    star_summaries: dict[str, ChildStarSummary] = Field(default_factory=dict)
    wishes_by_child: dict[str, list[StarWish]] = Field(default_factory=dict)
    reports: dict[str, ParentReport | None]
    stickers_by_child: dict[str, list[EarnedSticker]] = Field(default_factory=dict)
    budget: BudgetSummary

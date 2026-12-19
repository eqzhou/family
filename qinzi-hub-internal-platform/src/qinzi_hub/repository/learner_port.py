"""Explicit tenant contract for learner persistence consumers."""

from __future__ import annotations

from datetime import date
from typing import Literal, Protocol

from qinzi_hub.domain.models import (
    AgeInteractionMode,
    ChildProfile,
    EarnedSticker,
    LearningAttempt,
    MasteryRecord,
    ParentReport,
    SessionStats,
)
from qinzi_hub.domain.weekly_summary import WeeklyWholeChildSignals


class LearnerRepository(Protocol):
    """Persistence port for learner profiles and daily learning records."""

    def list_children(self, user_id: str) -> list[ChildProfile]: ...
    def get_child(self, user_id: str, child_id: str) -> ChildProfile: ...
    def update_child_preferences(
        self,
        user_id: str,
        child_id: str,
        *,
        display_name: str | None = None,
        age_years: float | None = None,
        avatar_emoji: str | None = None,
        mode: AgeInteractionMode | None = None,
        interests: list[str] | None = None,
        daily_limit_seconds: int | None = None,
        math_stage: str | None = None,
        english_stage: str | None = None,
        birth_date: str | None = None,
        gender: str | None = None,
        hidden_studios: list[str] | None = None,
        bedtime_hour: int | None = None,
    ) -> ChildProfile: ...
    def create_child(
        self,
        user_id: str,
        *,
        display_name: str,
        age_years: float,
        mode: AgeInteractionMode,
        avatar_emoji: str = "🌟",
        interests: list[str] | None = None,
        math_stage: Literal["M0", "M1", "M2", "M3"] = "M0",
        english_stage: Literal["E0", "E1", "E2", "E3"] = "E0",
        daily_limit_seconds: int = 0,
        birth_date: str = "",
        gender: str = "",
        hidden_studios: list[str] | None = None,
        bedtime_hour: int = 21,
    ) -> ChildProfile: ...
    def delete_child(self, user_id: str, child_id: str) -> list[str]: ...
    def list_mastery(
        self, user_id: str, child_id: str, domain: str | None = None
    ) -> list[MasteryRecord]: ...
    def record_word_listen(self, user_id: str, child_id: str, word_id: str) -> MasteryRecord: ...
    def record_attempt(self, user_id: str, attempt: LearningAttempt) -> MasteryRecord: ...
    def mark_skill_for_review(
        self,
        user_id: str,
        child_id: str,
        domain: Literal["math", "english", "ai_literacy"],
        skill_id: str,
    ) -> MasteryRecord: ...
    def get_session_stats(
        self, user_id: str, child_id: str, on_date: date | None = None
    ) -> SessionStats: ...
    def list_session_history(
        self, user_id: str, child_id: str, *, days: int = 14, end_date: date | None = None
    ) -> list[SessionStats]: ...
    def add_elapsed_seconds(
        self, user_id: str, child_id: str, delta_seconds: int, on_date: date | None = None
    ) -> SessionStats: ...
    def increment_completed_missions(
        self, user_id: str, child_id: str, on_date: date | None = None
    ) -> SessionStats: ...
    def grant_bonus_seconds(
        self,
        user_id: str,
        child_id: str,
        *,
        pin: str,
        bonus_seconds: int = 300,
        on_date: date | None = None,
    ) -> bool: ...
    def save_sticker(self, user_id: str, sticker: EarnedSticker) -> None: ...
    def list_stickers(self, user_id: str, child_id: str) -> list[EarnedSticker]: ...
    def delete_sticker(
        self, user_id: str, child_id: str, sticker_id: str
    ) -> EarnedSticker | None: ...
    def save_report(
        self, user_id: str, report: ParentReport, *, complete_mission: bool = False
    ) -> None: ...
    def get_latest_report(self, user_id: str, child_id: str) -> ParentReport | None: ...
    def list_reports(
        self, user_id: str, child_id: str, *, limit: int = 14
    ) -> list[ParentReport]: ...
    def get_weekly_whole_child_signals(
        self, user_id: str, child_id: str, *, end_date: date | None = None
    ) -> WeeklyWholeChildSignals: ...

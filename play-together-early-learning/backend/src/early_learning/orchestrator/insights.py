"""Orchestration helpers wiring curriculum catalogs into spaced-repetition and weekly digests."""

from __future__ import annotations

from collections.abc import Sequence
from datetime import date

from early_learning.curriculum.catalog import (
    MATH_SKILL_TITLES_ZH,
    MATH_SKILLS_BY_STAGE,
    VOCAB_BY_ID,
)
from qinzi_hub.domain.models import MasteryRecord
from qinzi_hub.domain.spaced_repetition import ReviewQueueSummary, build_review_queue
from qinzi_hub.domain.weekly_summary import WeeklyGrowthSummary, build_weekly_growth_summary
from qinzi_hub.repository.sqlite_repo import LearnerRepository

SUPPORTED_MATH_SKILLS: frozenset[str] = frozenset(
    sid for pool in MATH_SKILLS_BY_STAGE.values() for sid in pool
)
VOCAB_WORD_LABELS: dict[str, str] = {wid: vocab.word for wid, vocab in VOCAB_BY_ID.items()}


def build_child_review_queue(
    child_id: str,
    mastery: Sequence[MasteryRecord],
    *,
    as_of: date | None = None,
) -> ReviewQueueSummary:
    """Compute today's prioritized math & English spaced-repetition review queue for one child."""
    return build_review_queue(
        child_id,
        mastery,
        math_skill_titles=MATH_SKILL_TITLES_ZH,
        supported_math_skills=SUPPORTED_MATH_SKILLS,
        vocab_words=VOCAB_WORD_LABELS,
        as_of=as_of,
    )


def build_child_weekly_summary(
    repo: LearnerRepository,
    user_id: str,
    child_id: str,
    *,
    as_of: date | None = None,
) -> WeeklyGrowthSummary:
    """Load 14-day sessions, mastery, and recent reports to assemble a weekly parent card."""
    child = repo.get_child(user_id, child_id)
    sessions_14d = repo.list_session_history(user_id, child_id, days=14, end_date=as_of)
    mastery = repo.list_mastery(user_id, child_id)
    reports = repo.list_reports(user_id, child_id, limit=7)
    whole_child = repo.get_weekly_whole_child_signals(user_id, child_id, end_date=as_of)
    review_queue = build_child_review_queue(child.id, mastery, as_of=as_of)
    return build_weekly_growth_summary(
        child=child,
        sessions_14d=sessions_14d,
        mastery=mastery,
        reports=reports,
        review_queue=review_queue,
        math_skill_titles=MATH_SKILL_TITLES_ZH,
        vocab_words=VOCAB_WORD_LABELS,
        whole_child=whole_child,
        as_of=as_of,
    )

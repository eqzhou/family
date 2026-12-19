"""Pure child-friendly spaced-repetition scheduling over MasteryRecord history."""

from __future__ import annotations

from collections.abc import Collection, Mapping, Sequence
from datetime import date, datetime, timedelta
from typing import Literal

from pydantic import BaseModel, Field
from qinzi_hub.domain.models import MasteryRecord, SubjectDomain
from qinzi_hub.time_utils import app_timezone, app_today

# Leitner-inspired review intervals (days) calibrated for 3.5–7yo playful retention.
REVIEW_INTERVAL_DAYS_BY_LEVEL: dict[int, int] = {
    0: 1,
    1: 3,
    2: 7,
    3: 14,
}

DueReason = Literal["struggled", "overdue", "due_today"]


class ReviewItem(BaseModel):
    """Single curriculum skill or vocabulary word due for spaced-repetition reinforcement."""

    domain: SubjectDomain
    skill_id: str
    label: str
    level: int = Field(default=0, ge=0, le=3)
    due_reason: DueReason
    overdue_days: int = Field(default=0, ge=0)
    next_review_date: str
    priority_score: float
    last_practiced: str | None = None
    target_studio: str = ""
    target_tab: str | None = None


class ReviewQueueSummary(BaseModel):
    """Due review snapshot for one child across math and English domains."""

    child_id: str
    as_of_date: str
    due_total: int = 0
    math_due_count: int = 0
    english_due_count: int = 0
    math_due: list[ReviewItem] = Field(default_factory=list)
    english_due: list[ReviewItem] = Field(default_factory=list)
    recommended_track: Literal["math", "english"] | None = None


def parse_practiced_date(raw: str | None) -> date | None:
    """Parse stored ISO date/datetime string into a calendar date in app timezone."""
    if not raw or not raw.strip():
        return None
    cleaned = raw.strip()
    if cleaned.endswith("Z"):
        cleaned = cleaned[:-1] + "+00:00"
    try:
        dt = datetime.fromisoformat(cleaned)
    except ValueError:
        try:
            return date.fromisoformat(cleaned[:10])
        except ValueError:
            return None
    if dt.tzinfo is not None:
        return dt.astimezone(app_timezone()).date()
    return dt.date()


def interval_days_for_mastery(record: MasteryRecord) -> int:
    """Return spaced-repetition review interval (in days) for a mastery record."""
    if record.needs_review or record.wrong_streak >= 2:
        return 0
    clamped = max(0, min(3, record.level))
    return REVIEW_INTERVAL_DAYS_BY_LEVEL[clamped]


def compute_next_review_date(record: MasteryRecord, *, as_of: date | None = None) -> date | None:
    """Compute the next scheduled review date, or None if the item has no practice history."""
    today = as_of or app_today()
    if record.needs_review or record.wrong_streak >= 2:
        return today
    has_engagement = record.total_attempts > 0 or record.listen_count > 0 or record.level > 0
    practiced_on = parse_practiced_date(record.last_practiced)
    if practiced_on is None:
        return today if has_engagement else None
    return practiced_on + timedelta(days=interval_days_for_mastery(record))


def evaluate_review_item(
    record: MasteryRecord,
    *,
    label: str,
    as_of: date | None = None,
    target_studio: str = "",
    target_tab: str | None = None,
) -> ReviewItem | None:
    """Return a prioritized ReviewItem when the skill/word is due on or before ``as_of``."""
    today = as_of or app_today()
    next_due = compute_next_review_date(record, as_of=today)
    if next_due is None or next_due > today:
        return None

    is_struggled = record.needs_review or record.wrong_streak >= 2
    overdue_days = max(0, (today - next_due).days)
    if is_struggled:
        reason: DueReason = "struggled"
        priority = 100.0 + min(30.0, record.wrong_streak * 5.0) + (3 - record.level) * 4.0
    elif overdue_days > 0:
        reason = "overdue"
        interval = max(1, interval_days_for_mastery(record))
        priority = 50.0 + min(40.0, (overdue_days / interval) * 15.0) + (3 - record.level) * 3.0
    else:
        reason = "due_today"
        priority = 20.0 + (3 - record.level) * 3.0

    return ReviewItem(
        domain=record.domain,
        skill_id=record.skill_id,
        label=label,
        level=record.level,
        due_reason=reason,
        overdue_days=overdue_days,
        next_review_date=next_due.isoformat(),
        priority_score=round(priority, 2),
        last_practiced=record.last_practiced,
        target_studio=target_studio,
        target_tab=target_tab,
    )


def _sort_key(item: ReviewItem) -> tuple[float, int, str]:
    return (-item.priority_score, -item.overdue_days, item.skill_id)


def build_review_queue(
    child_id: str,
    mastery: Sequence[MasteryRecord],
    *,
    math_skill_titles: Mapping[str, str],
    supported_math_skills: Collection[str],
    vocab_words: Mapping[str, str],
    math_routes: Mapping[str, tuple[str, str | None]] | None = None,
    english_routes: Mapping[str, tuple[str, str | None]] | None = None,
    as_of: date | None = None,
    max_items_per_domain: int = 8,
) -> ReviewQueueSummary:
    """Build a deterministic due-review queue for math skills and English vocabulary/phonics."""
    today = as_of or app_today()
    math_items: list[ReviewItem] = []
    english_items: list[ReviewItem] = []

    for rec in mastery:
        if rec.domain == "math" and rec.skill_id in supported_math_skills:
            studio, tab = (
                math_routes.get(rec.skill_id, ("math", None))
                if math_routes is not None
                else ("math", None)
            )
            item = evaluate_review_item(
                rec,
                label=math_skill_titles.get(rec.skill_id, rec.skill_id),
                as_of=today,
                target_studio=studio,
                target_tab=tab,
            )
            if item is not None:
                math_items.append(item)
        elif rec.domain == "english" and rec.skill_id in vocab_words:
            studio, tab = (
                english_routes.get(rec.skill_id, ("vocab_wall", "quiz"))
                if english_routes is not None
                else ("vocab_wall", "quiz")
            )
            item = evaluate_review_item(
                rec,
                label=vocab_words[rec.skill_id],
                as_of=today,
                target_studio=studio,
                target_tab=tab,
            )
            if item is not None:
                english_items.append(item)

    math_items.sort(key=_sort_key)
    english_items.sort(key=_sort_key)
    math_count = len(math_items)
    english_count = len(english_items)

    recommended: Literal["math", "english"] | None = None
    if math_count > 0 or english_count > 0:
        top_math = math_items[0].priority_score if math_items else -1.0
        top_eng = english_items[0].priority_score if english_items else -1.0
        recommended = "math" if top_math >= top_eng else "english"

    return ReviewQueueSummary(
        child_id=child_id,
        as_of_date=today.isoformat(),
        due_total=math_count + english_count,
        math_due_count=math_count,
        english_due_count=english_count,
        math_due=math_items[: max(1, max_items_per_domain)],
        english_due=english_items[: max(1, max_items_per_domain)],
        recommended_track=recommended,
    )


def prioritized_math_review_ids(
    mastery: Sequence[MasteryRecord],
    *,
    supported_math_skills: Collection[str],
    as_of: date | None = None,
) -> list[str]:
    """Return supported math skill IDs due for spaced-repetition review, highest urgency first."""
    today = as_of or app_today()
    due: list[ReviewItem] = []
    for rec in mastery:
        if rec.domain != "math" or rec.skill_id not in supported_math_skills:
            continue
        item = evaluate_review_item(rec, label=rec.skill_id, as_of=today)
        if item is not None:
            due.append(item)
    due.sort(key=_sort_key)
    return [item.skill_id for item in due]


def prioritized_english_review_ids(
    mastery: Sequence[MasteryRecord],
    *,
    allowed_vocab_ids: Collection[str],
    as_of: date | None = None,
) -> list[str]:
    """Return allowed English vocab IDs due for spaced-repetition review, highest urgency first."""
    today = as_of or app_today()
    due: list[ReviewItem] = []
    for rec in mastery:
        if rec.domain != "english" or rec.skill_id not in allowed_vocab_ids:
            continue
        item = evaluate_review_item(rec, label=rec.skill_id, as_of=today)
        if item is not None:
            due.append(item)
    due.sort(key=_sort_key)
    return [item.skill_id for item in due]

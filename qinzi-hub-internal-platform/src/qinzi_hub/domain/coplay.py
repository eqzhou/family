"""Pure domain contracts and fair-share allocation for sibling co-play & shared family wishes."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field
from qinzi_hub.domain.stars import ChildStarSummary
from qinzi_hub.repository.star_wishes_store import InsufficientStarsError

CoPlayKind = Literal["vocab", "number"]


class FamilySharedWish(BaseModel):
    """Household-level goal powered by stars from all siblings together."""

    id: str
    title_zh: str
    icon_key: str = "frog"
    target_stars: int = Field(ge=1)
    redeemed_count: int = Field(default=0, ge=0)
    is_active: bool = True
    ready_to_redeem: bool = False
    created_at: str
    updated_at: str


class SiblingContribution(BaseModel):
    """Single child's star contribution inside the household shared wish bar."""

    child_id: str
    display_name: str
    avatar_emoji: str
    available_stars: int = 0
    total_earned: int = 0
    today_earned: int = 0


class FamilyWishesBundle(BaseModel):
    """Shared family wishes plus per-child star contribution totals."""

    wishes: list[FamilySharedWish]
    total_available_stars: int
    total_earned_stars: int
    children_contributions: list[SiblingContribution]


class CoPlayAnswerResult(BaseModel):
    """Outcome of answering a sibling co-play challenge round."""

    round_id: str
    correct: bool
    duplicate: bool = False
    teacher_id: str
    learner_id: str
    teacher_delta: int = 0
    learner_delta: int = 0
    teacher_capped: bool = False
    learner_capped: bool = False
    teacher_summary: ChildStarSummary | None = None
    learner_summary: ChildStarSummary | None = None


def allocate_shared_cost(balances: dict[str, int], target: int) -> dict[str, int]:
    """Fairly split a wish cost across children via round-robin deduction without negatives."""
    safe_target = max(0, int(target))
    remaining_bal = {cid: max(0, int(bal)) for cid, bal in balances.items()}
    if sum(remaining_bal.values()) < safe_target:
        raise InsufficientStarsError("全家可用星星总数还不够兑现这个大心愿哦")
    deductions = {cid: 0 for cid in sorted(remaining_bal)}
    left = safe_target
    ordered_ids = sorted(remaining_bal)
    while left > 0:
        progressed = False
        for cid in ordered_ids:
            if left == 0:
                break
            if remaining_bal[cid] > 0:
                remaining_bal[cid] -= 1
                deductions[cid] += 1
                left -= 1
                progressed = True
        if not progressed:
            break
    return {cid: amt for cid, amt in deductions.items() if amt > 0}

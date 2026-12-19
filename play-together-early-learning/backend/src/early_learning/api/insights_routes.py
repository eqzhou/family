"""Authenticated spaced-repetition review queue, action overview & weekly summary routes."""

from __future__ import annotations

from typing import Literal

from early_learning.api.auth_deps import require_principal, verify_csrf
from early_learning.api.auth_routes import PrincipalDep
from early_learning.curriculum.catalog import VOCAB_BY_ID
from early_learning.orchestrator.insights import (
    PHONICS_SKILL_TITLES_ZH,
    SUPPORTED_MATH_SKILLS,
    build_child_review_queue,
    build_child_weekly_summary,
)
from early_learning.orchestrator.stage_progress import (
    ParentActionOverview,
    build_parent_action_overview,
)
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from qinzi_hub.domain.models import MasteryRecord
from qinzi_hub.domain.spaced_repetition import ReviewQueueSummary
from qinzi_hub.domain.weekly_summary import WeeklyGrowthSummary
from qinzi_hub.repository.sqlite_repo import LearnerRepository


class PrioritizeReviewReq(BaseModel):
    domain: Literal["math", "english"]
    skill_id: str = Field(min_length=1, max_length=64)


def build_insights_router(*, repo: LearnerRepository) -> APIRouter:
    """Create APIRouter for adaptive review queues, parent action console & weekly summaries."""
    router = APIRouter(dependencies=[Depends(require_principal), Depends(verify_csrf)])

    @router.get("/api/children/{child_id}/review-queue")
    def get_child_review_queue(principal: PrincipalDep, child_id: str) -> ReviewQueueSummary:
        try:
            _ = repo.get_child(principal.user_id, child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        mastery = repo.list_mastery(principal.user_id, child_id)
        return build_child_review_queue(child_id, mastery)

    @router.post("/api/children/{child_id}/review-queue/prioritize")
    def prioritize_review_item(
        principal: PrincipalDep, child_id: str, req: PrioritizeReviewReq
    ) -> dict[str, object]:
        sid = req.skill_id.strip()
        if req.domain == "math" and sid not in SUPPORTED_MATH_SKILLS:
            raise HTTPException(status_code=422, detail="不支持的数学技能编号")
        if req.domain == "english" and sid not in VOCAB_BY_ID and sid not in PHONICS_SKILL_TITLES_ZH:
            raise HTTPException(status_code=422, detail="不支持的英语词条或拼读技能")
        try:
            updated: MasteryRecord = repo.mark_skill_for_review(
                principal.user_id, child_id, req.domain, sid
            )
            queue = build_child_review_queue(child_id, repo.list_mastery(principal.user_id, child_id))
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        return {"mastery": updated, "review_queue": queue}

    @router.get("/api/parent/children/{child_id}/action-overview")
    def get_child_action_overview(principal: PrincipalDep, child_id: str) -> ParentActionOverview:
        try:
            child = repo.get_child(principal.user_id, child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        mastery = repo.list_mastery(principal.user_id, child_id)
        return build_parent_action_overview(child, mastery)

    @router.get("/api/parent/children/{child_id}/weekly-summary")
    def get_child_weekly_summary(principal: PrincipalDep, child_id: str) -> WeeklyGrowthSummary:
        try:
            return build_child_weekly_summary(repo, principal.user_id, child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    return router

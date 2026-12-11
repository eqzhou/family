"""Authenticated spaced-repetition review queue and parent weekly growth summary routes."""

from __future__ import annotations

from early_learning.api.auth_deps import require_principal, verify_csrf
from early_learning.api.auth_routes import PrincipalDep
from early_learning.orchestrator.insights import (
    build_child_review_queue,
    build_child_weekly_summary,
)
from fastapi import APIRouter, Depends, HTTPException
from qinzi_hub.domain.spaced_repetition import ReviewQueueSummary
from qinzi_hub.domain.weekly_summary import WeeklyGrowthSummary
from qinzi_hub.repository.sqlite_repo import LearnerRepository


def build_insights_router(*, repo: LearnerRepository) -> APIRouter:
    """Create APIRouter for adaptive review queues and shareable weekly parent summaries."""
    router = APIRouter(dependencies=[Depends(require_principal), Depends(verify_csrf)])

    @router.get("/api/children/{child_id}/review-queue")
    def get_child_review_queue(principal: PrincipalDep, child_id: str) -> ReviewQueueSummary:
        try:
            _ = repo.get_child(principal.user_id, child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        mastery = repo.list_mastery(principal.user_id, child_id)
        return build_child_review_queue(child_id, mastery)

    @router.get("/api/parent/children/{child_id}/weekly-summary")
    def get_child_weekly_summary(principal: PrincipalDep, child_id: str) -> WeeklyGrowthSummary:
        try:
            return build_child_weekly_summary(repo, principal.user_id, child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    return router

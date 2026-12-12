"""Reusable Family Moments (家庭时光) API router mountable standalone or inside the main family hub."""

from __future__ import annotations

from collections.abc import Callable

from fastapi import APIRouter, Depends, HTTPException
from qinzi_hub.domain.auth import Principal
from qinzi_hub.repository.sqlite_repo import LearnerRepository
from qinzi_hub.repository.stars_store import StarsRepository

from family_moments.domain import (
    CheckinHabitReq,
    CheckinHabitResult,
    CreateHabitReq,
    FamilyHabitItem,
    FamilyMomentsOverview,
)
from family_moments.store import FamilyMomentsStore


def build_family_moments_router(
    *,
    repo: LearnerRepository,
    moments_store: FamilyMomentsStore,
    require_principal_dep: Callable[..., Principal],
    verify_csrf_dep: Callable[..., None],
    stars_store: StarsRepository | None = None,
) -> APIRouter:
    """Create tenant-isolated `/api/family-moments/*` router backed purely by `qinzi-hub` ports."""
    router = APIRouter(
        prefix="/api/family-moments",
        dependencies=[Depends(require_principal_dep), Depends(verify_csrf_dep)],
    )

    @router.get("/{child_id}")
    def get_family_moments(
        child_id: str,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> FamilyMomentsOverview:
        try:
            child = repo.get_child(principal.user_id, child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        return moments_store.get_overview(principal.user_id, child)

    @router.post("/{child_id}/checkins")
    def checkin_family_habit(
        child_id: str,
        req: CheckinHabitReq,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> CheckinHabitResult:
        try:
            child = repo.get_child(principal.user_id, child_id)
            return moments_store.checkin_habit(
                principal.user_id,
                child,
                habit_id=req.habit_id,
                note_zh=req.note_zh,
                stars_store=stars_store,
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @router.post("/{child_id}/habits", status_code=201)
    def create_family_habit(
        child_id: str,
        req: CreateHabitReq,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> FamilyHabitItem:
        try:
            _ = repo.get_child(principal.user_id, child_id)
            return moments_store.create_habit(principal.user_id, child_id, req)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    @router.delete("/{child_id}/habits/{habit_id}")
    def archive_family_habit(
        child_id: str,
        habit_id: str,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> dict[str, bool]:
        try:
            _ = repo.get_child(principal.user_id, child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        ok = moments_store.archive_habit(principal.user_id, child_id, habit_id)
        if not ok:
            raise HTTPException(status_code=404, detail="未找到该陪伴习惯")
        return {"deleted": True}

    return router

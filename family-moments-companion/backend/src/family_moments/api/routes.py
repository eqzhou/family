"""Reusable Family Moments (家庭时光) API router mountable standalone or inside the main family hub."""

from __future__ import annotations

from collections.abc import Callable
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from qinzi_hub.domain.auth import Principal
from qinzi_hub.repository.media_store import MediaStore, MediaValidationError
from qinzi_hub.repository.sqlite_repo import LearnerRepository
from qinzi_hub.repository.stars_store import InsufficientStarsError, StarsRepository

from family_moments.domain import (
    BatchCheckinReq,
    BatchCheckinResult,
    CheckinHabitReq,
    CheckinHabitResult,
    CreateHabitReq,
    FamilyHabitItem,
    FamilyHistoryResponse,
    FamilyMomentsOverview,
    ReorderHabitsReq,
    RevokeCheckinResult,
    UpdateHabitReq,
)
from family_moments.store import FamilyMomentsStore


def build_family_moments_router(
    *,
    repo: LearnerRepository,
    moments_store: FamilyMomentsStore,
    require_principal_dep: Callable[..., Principal],
    verify_csrf_dep: Callable[..., None],
    stars_store: StarsRepository | None = None,
    media_store: MediaStore | None = None,
) -> APIRouter:
    """Create tenant-isolated `/api/family-moments/*` router backed purely by `qinzi-hub` ports."""
    router = APIRouter(
        prefix="/api/family-moments",
        dependencies=[Depends(require_principal_dep), Depends(verify_csrf_dep)],
    )

    @router.post("/batch-checkins")
    def batch_checkin_family_habits(
        req: BatchCheckinReq,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> BatchCheckinResult:
        try:
            result, removed_media_ids = moments_store.batch_checkin_with_media(
                principal.user_id, req, stars_store=stars_store
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except (MediaValidationError, ValueError) as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        if media_store is not None and removed_media_ids:
            media_store.delete_media_if_unreferenced(principal.user_id, removed_media_ids)
        return result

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

    @router.get("/{child_id}/history")
    def get_family_history(
        child_id: str,
        month: Annotated[str, Query(max_length=16)] = "",
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> FamilyHistoryResponse:
        try:
            _ = repo.get_child(principal.user_id, child_id)
            return moments_store.get_history(
                principal.user_id, child_id, month=month or None
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    @router.post("/{child_id}/checkins")
    def checkin_family_habit(
        child_id: str,
        req: CheckinHabitReq,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> CheckinHabitResult:
        try:
            child = repo.get_child(principal.user_id, child_id)
            result, removed_media_ids = moments_store.checkin_habit_with_media(
                principal.user_id,
                child,
                habit_id=req.habit_id,
                note_zh=req.note_zh,
                clear_note=req.clear_note,
                checkin_date=req.checkin_date,
                companion_role=req.companion_role,
                photo_url=req.photo_url,
                mood_tag=req.mood_tag,
                sync_to_growth_album=req.sync_to_growth_album,
                stars_store=stars_store,
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except (MediaValidationError, ValueError) as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        if media_store is not None and removed_media_ids:
            media_store.delete_media_if_unreferenced(principal.user_id, removed_media_ids)
        return result

    @router.delete("/{child_id}/checkins/{habit_id}")
    def revoke_family_checkin(
        child_id: str,
        habit_id: str,
        date: Annotated[str, Query(max_length=16)] = "",
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> RevokeCheckinResult:
        try:
            child = repo.get_child(principal.user_id, child_id)
            result, removed_media_ids = moments_store.revoke_checkin(
                principal.user_id,
                child,
                habit_id=habit_id,
                checkin_date=date or None,
                stars_store=stars_store,
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except InsufficientStarsError as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        if media_store is not None and removed_media_ids:
            media_store.delete_media_if_unreferenced(principal.user_id, removed_media_ids)
        return result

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

    @router.post("/{child_id}/habits/reorder")
    def reorder_family_habits(
        child_id: str,
        req: ReorderHabitsReq,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> dict[str, bool]:
        try:
            _ = repo.get_child(principal.user_id, child_id)
            moments_store.reorder_habits(principal.user_id, child_id, req.ordered_ids)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        return {"ok": True}

    @router.patch("/{child_id}/habits/{habit_id}")
    def update_family_habit(
        child_id: str,
        habit_id: str,
        req: UpdateHabitReq,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> FamilyHabitItem:
        try:
            _ = repo.get_child(principal.user_id, child_id)
            return moments_store.update_habit(principal.user_id, child_id, habit_id, req)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    @router.post("/{child_id}/habits/{habit_id}/restore")
    def restore_family_habit(
        child_id: str,
        habit_id: str,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> FamilyHabitItem:
        try:
            _ = repo.get_child(principal.user_id, child_id)
            return moments_store.restore_habit(principal.user_id, child_id, habit_id)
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

"""Reusable Tiny Steps (小脚印) API router mountable standalone or inside the main family hub."""

from __future__ import annotations

from collections.abc import Callable

from fastapi import APIRouter, Depends, HTTPException
from qinzi_hub.domain.auth import Principal
from qinzi_hub.repository.sqlite_repo import LearnerRepository
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.repository.storybook_store import StorybookRepository

from tiny_steps.domain import CreateMilestoneReq, GrowthAlbumResponse
from tiny_steps.service import GrowthMilestoneStore, assemble_growth_album


def build_growth_album_router(
    *,
    repo: LearnerRepository,
    milestone_store: GrowthMilestoneStore,
    book_store: StorybookRepository,
    require_principal_dep: Callable[..., Principal],
    verify_csrf_dep: Callable[..., None],
    stars_store: StarsRepository | None = None,
) -> APIRouter:
    """Create tenant-isolated `/api/growth-album/*` router backed purely by `qinzi-hub` ports."""
    router = APIRouter(
        prefix="/api/growth-album",
        dependencies=[Depends(require_principal_dep), Depends(verify_csrf_dep)],
    )

    @router.get("/{child_id}")
    def get_child_growth_album(
        child_id: str,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> GrowthAlbumResponse:
        try:
            child = repo.get_child(principal.user_id, child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        milestones = milestone_store.list_milestones(principal.user_id, child_id)
        stickers = repo.list_stickers(principal.user_id, child_id)
        books = book_store.list_books(principal.user_id, child_id)
        mastery = repo.list_mastery(principal.user_id, child_id)
        star_events = (
            stars_store.get_summary(principal.user_id, child_id, recent_limit=40).recent_events
            if stars_store is not None
            else []
        )
        return assemble_growth_album(
            child=child,
            milestones=milestones,
            stickers=stickers,
            books=books,
            mastery=mastery,
            star_events=star_events,
        )

    @router.post("/{child_id}/milestones", status_code=201)
    def create_child_milestone(
        child_id: str,
        req: CreateMilestoneReq,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> dict[str, object]:
        try:
            _ = repo.get_child(principal.user_id, child_id)
            created = milestone_store.create_milestone(principal.user_id, child_id, req)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

        stars_earned = 0
        if stars_store is not None:
            award = stars_store.award_stars(
                principal.user_id,
                child_id,
                delta=1,
                source="growth_milestone",
                source_key=f"milestone:{created.id}",
                reason_zh=f"记录成长脚印「{created.title_zh}」",
            )
            stars_earned = award.delta_applied
        return {"milestone": created, "stars_earned": stars_earned}

    @router.delete("/{child_id}/milestones/{milestone_id}")
    def delete_child_milestone(
        child_id: str,
        milestone_id: str,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> dict[str, bool]:
        try:
            _ = repo.get_child(principal.user_id, child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        removed = milestone_store.delete_milestone(principal.user_id, child_id, milestone_id)
        if not removed:
            raise HTTPException(status_code=404, detail="未找到该成长记录")
        return {"deleted": True}

    return router

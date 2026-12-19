"""Authenticated API routes for Star Jar, Family Wishes, and Continue Learning resume state."""

from __future__ import annotations

from typing import Annotated

from early_learning.api.auth_deps import require_principal, verify_csrf
from early_learning.api.auth_routes import PrincipalDep
from early_learning.api.pin_guard import require_parent_pin_if_locked
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field, StringConstraints
from qinzi_hub.domain.progress import ALLOWED_STUDIO_IDS, ChildResumeBundle, ResumeState
from qinzi_hub.domain.stars import (
    CLIENT_AWARD_SOURCES,
    ClientAwardSource,
    StarAwardResult,
    StarWish,
)
from qinzi_hub.repository.parent_settings import ParentSettingsRepository
from qinzi_hub.repository.progress_store import ProgressRepository
from qinzi_hub.repository.stars_store import InsufficientStarsError, StarsRepository
from qinzi_hub.safety.session_auth import DualDimensionRateLimiter

NonEmptyReason = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
NonEmptyWishTitle = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]


class ClientAwardStarReq(BaseModel):
    source: ClientAwardSource
    delta: int = Field(default=1, ge=1, le=2)
    reason_zh: str = Field(default="", max_length=100)
    source_key: str | None = Field(default=None, max_length=120)


class ParentBonusStarReq(BaseModel):
    delta: int = Field(default=1, ge=1, le=20)
    reason_zh: NonEmptyReason


class CreateWishReq(BaseModel):
    title_zh: NonEmptyWishTitle
    cost_stars: int = Field(ge=1, le=500)
    icon_key: str = Field(default="star", max_length=32)


class UpdateWishReq(BaseModel):
    title_zh: NonEmptyWishTitle | None = None
    cost_stars: int | None = Field(default=None, ge=1, le=500)
    icon_key: str | None = Field(default=None, max_length=32)


class UpsertResumeReq(BaseModel):
    title_zh: str = Field(default="", max_length=60)
    subtitle_zh: str = Field(default="", max_length=120)
    cursor: dict[str, object] = Field(default_factory=dict)


def build_progress_router(
    *,
    stars_store: StarsRepository,
    progress_store: ProgressRepository,
    parent_settings: ParentSettingsRepository | None = None,
    pin_limiter: DualDimensionRateLimiter | None = None,
    trusted_proxy_ips: tuple[str, ...] = (),
) -> APIRouter:
    """Create APIRouter for child stars, parent family wishes, and studio resume pointers."""
    router = APIRouter(dependencies=[Depends(require_principal), Depends(verify_csrf)])
    limiter = pin_limiter or DualDimensionRateLimiter(
        ip_max_attempts=10, username_max_attempts=5, window_seconds=300.0
    )

    def _guard_parent(request: Request, user_id: str, detail: str) -> None:
        require_parent_pin_if_locked(
            parent_settings=parent_settings,
            pin_limiter=limiter,
            request=request,
            user_id=user_id,
            trusted_proxy_ips=trusted_proxy_ips,
            detail=detail,
        )

    @router.get("/api/children/{child_id}/stars")
    def get_child_stars(
        principal: PrincipalDep,
        child_id: str,
        limit: int = Query(default=20, ge=1, le=50),
    ) -> dict[str, object]:
        summary = stars_store.get_summary(principal.user_id, child_id, recent_limit=limit)
        wishes = stars_store.list_wishes(principal.user_id, child_id)
        return {"summary": summary, "wishes": wishes, "events": summary.recent_events}

    @router.post("/api/children/{child_id}/stars/award")
    def award_child_star(
        principal: PrincipalDep, child_id: str, req: ClientAwardStarReq
    ) -> StarAwardResult:
        if req.source not in CLIENT_AWARD_SOURCES:
            raise HTTPException(status_code=422, detail="不支持的星星来源")
        return stars_store.award_stars(
            principal.user_id,
            child_id,
            delta=req.delta,
            source=req.source,
            reason_zh=req.reason_zh,
            source_key=req.source_key,
            apply_daily_cap=True,
        )

    @router.post("/api/parent/children/{child_id}/stars/bonus")
    def grant_parent_bonus_stars(
        principal: PrincipalDep, child_id: str, req: ParentBonusStarReq, request: Request
    ) -> StarAwardResult:
        _guard_parent(request, principal.user_id, "已开启家长门禁，发放奖励星请先验证家长 PIN")
        return stars_store.award_stars(
            principal.user_id,
            child_id,
            delta=req.delta,
            source="parent_bonus",
            reason_zh=f"爸妈夸奖：{req.reason_zh.strip()}",
            apply_daily_cap=False,
        )

    @router.get("/api/parent/children/{child_id}/wishes")
    def list_child_wishes(principal: PrincipalDep, child_id: str) -> list[StarWish]:
        return stars_store.list_wishes(principal.user_id, child_id)

    @router.post("/api/parent/children/{child_id}/wishes", status_code=201)
    def create_child_wish(
        principal: PrincipalDep, child_id: str, req: CreateWishReq, request: Request
    ) -> StarWish:
        _guard_parent(request, principal.user_id, "已开启家长门禁，管理心愿请先验证家长 PIN")
        try:
            return stars_store.create_wish(
                principal.user_id,
                child_id,
                title_zh=req.title_zh,
                cost_stars=req.cost_stars,
                icon_key=req.icon_key,
            )
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    @router.patch("/api/parent/children/{child_id}/wishes/{wish_id}")
    def update_child_wish(
        principal: PrincipalDep, child_id: str, wish_id: str, req: UpdateWishReq, request: Request
    ) -> StarWish:
        _guard_parent(request, principal.user_id, "已开启家长门禁，修改心愿请先验证家长 PIN")
        try:
            return stars_store.update_wish(
                principal.user_id,
                child_id,
                wish_id,
                title_zh=req.title_zh,
                cost_stars=req.cost_stars,
                icon_key=req.icon_key,
            )
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    @router.delete("/api/parent/children/{child_id}/wishes/{wish_id}")
    def delete_child_wish(
        principal: PrincipalDep, child_id: str, wish_id: str, request: Request
    ) -> dict[str, bool]:
        _guard_parent(request, principal.user_id, "已开启家长门禁，删除心愿请先验证家长 PIN")
        stars_store.delete_wish(principal.user_id, child_id, wish_id)
        return {"deleted": True}

    @router.post("/api/parent/children/{child_id}/wishes/{wish_id}/redeem")
    def redeem_child_wish(
        principal: PrincipalDep, child_id: str, wish_id: str, request: Request
    ) -> dict[str, object]:
        _guard_parent(request, principal.user_id, "已开启家长门禁，兑现心愿请先验证家长 PIN")
        try:
            wish, summary = stars_store.redeem_wish(principal.user_id, child_id, wish_id)
            return {"wish": wish, "summary": summary}
        except InsufficientStarsError as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc

    @router.get("/api/children/{child_id}/resume")
    def get_child_resume(principal: PrincipalDep, child_id: str) -> ChildResumeBundle:
        return progress_store.get_child_resume_bundle(principal.user_id, child_id)

    @router.put("/api/children/{child_id}/resume/{studio}")
    def upsert_child_resume(
        principal: PrincipalDep, child_id: str, studio: str, req: UpsertResumeReq
    ) -> ResumeState:
        if studio not in ALLOWED_STUDIO_IDS:
            raise HTTPException(status_code=422, detail=f"未知工坊标识: {studio}")
        try:
            return progress_store.upsert_resume_state(
                principal.user_id,
                child_id,
                studio=studio,
                title_zh=req.title_zh,
                subtitle_zh=req.subtitle_zh,
                cursor=req.cursor,
            )
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    return router

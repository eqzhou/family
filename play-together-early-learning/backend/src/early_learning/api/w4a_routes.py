"""Authenticated API routes for Daily 3-Step Plan, Sticker Album & Sibling Co-Play (Slice W4A)."""

from __future__ import annotations

import random
from pathlib import Path
from typing import Annotated

from early_learning.api.auth_deps import require_principal, verify_csrf
from early_learning.api.auth_routes import PrincipalDep
from early_learning.api.pin_guard import require_parent_pin_if_locked
from early_learning.curriculum.catalog import CORE_VOCAB, COUNTABLE_ICONS
from early_learning.orchestrator.daily_plan import DailyPlanDTO, build_daily_plan
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field, StringConstraints
from qinzi_hub.domain.achievements import LockedAssetError, SaveStickerBoardReq, StickerAlbumDTO
from qinzi_hub.domain.coplay import CoPlayAnswerResult, CoPlayKind, FamilyWishesBundle
from qinzi_hub.repository.achievement_store import AchievementStore
from qinzi_hub.repository.coplay_store import CoPlayStore
from qinzi_hub.repository.parent_settings import ParentSettingsRepository
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.repository.star_wishes_store import InsufficientStarsError
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.safety.session_auth import DualDimensionRateLimiter

NonEmptyTitle = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
_STAGE_ORDER = {"E0": 0, "E1": 1, "E2": 2, "E3": 3}


class CreateCoPlayRoundReq(BaseModel):
    teacher_id: str = Field(min_length=1, max_length=64)
    learner_id: str = Field(min_length=1, max_length=64)
    kind: CoPlayKind = "vocab"
    exclude_id: str = Field(default="", max_length=64)


class AnswerCoPlayRoundReq(BaseModel):
    choice_id: str = Field(min_length=1, max_length=64)


class CreateFamilyWishReq(BaseModel):
    title_zh: NonEmptyTitle
    target_stars: int = Field(ge=1, le=1000)
    icon_key: str = Field(default="frog", max_length=32)


class RedeemFamilyWishReq(BaseModel):
    parent_pin: str = Field(default="", max_length=16)


def _build_vocab_challenge(stage: str, exclude_id: str, rng: random.Random) -> tuple[str, dict[str, object]]:
    max_lvl = _STAGE_ORDER.get(stage, 0)
    pool = [w for w in CORE_VOCAB if _STAGE_ORDER.get(w.stage, 0) <= max_lvl]
    if len(pool) < 6:
        pool = list(CORE_VOCAB)
    candidates = [w for w in pool if w.id != exclude_id] or pool
    target = rng.choice(candidates)
    used_icons = {target.icon_key}
    distractors = []
    shuffled = list(pool)
    rng.shuffle(shuffled)
    for item in shuffled:
        if item.id == target.id or item.icon_key in used_icons:
            continue
        used_icons.add(item.icon_key)
        distractors.append(item)
        if len(distractors) == 2:
            break
    choices = [target, *distractors]
    rng.shuffle(choices)
    payload: dict[str, object] = {
        "kind": "vocab",
        "challenge_key": target.id,
        "teacher_card": {
            "prompt_zh": "读出这个英文词或做动作提示，让小伙伴拍出正确大图！",
            "english_word": target.word,
            "phonics_sound": target.phonics_sound,
            "hint_zh": target.parent_note_zh,
            "icon_key": target.icon_key,
        },
        "choices": [
            {
                "id": c.id,
                "label": c.word,
                "icon_key": c.icon_key,
                "color_hex": c.color_hex,
                "badge_emoji": c.badge_emoji,
                "count": 0,
            }
            for c in choices
        ],
    }
    return target.id, payload


def _build_number_challenge(
    age_years: float, math_stage: str, exclude_id: str, rng: random.Random
) -> tuple[str, dict[str, object]]:
    max_n = 5 if (age_years <= 4.5 or math_stage == "M0") else 10
    nums = list(range(1, max_n + 1))
    candidates = [n for n in nums if str(n) != exclude_id] or nums
    target = rng.choice(candidates)
    distractors = rng.sample([n for n in nums if n != target], k=min(2, len(nums) - 1))
    choices = [target, *distractors]
    rng.shuffle(choices)
    icon_key, unit_zh = rng.choice(COUNTABLE_ICONS)
    correct_id = str(target)
    payload: dict[str, object] = {
        "kind": "number",
        "challenge_key": correct_id,
        "teacher_card": {
            "prompt_zh": f"请用手指或拍手提示「{target} {unit_zh}」，让小伙伴拍出正确数量！",
            "english_word": f"{target}",
            "phonics_sound": f"{target} {unit_zh}",
            "hint_zh": f"目标数量：{target} {unit_zh}",
            "icon_key": icon_key,
        },
        "choices": [
            {
                "id": str(n),
                "label": f"{n}",
                "icon_key": icon_key,
                "color_hex": "#388660",
                "badge_emoji": "",
                "count": n,
            }
            for n in choices
        ],
    }
    return correct_id, payload


def build_w4a_router(
    *,
    db_path: Path,
    repo: SQLiteLearnerRepository,
    stars_store: StarsRepository,
    achievement_store: AchievementStore,
    coplay_store: CoPlayStore,
    parent_settings: ParentSettingsRepository | None = None,
    pin_limiter: DualDimensionRateLimiter | None = None,
    trusted_proxy_ips: tuple[str, ...] = (),
) -> APIRouter:
    """Create authenticated APIRouter for Daily 3-Step Plan, Sticker Album, and Sibling Co-Play."""
    router = APIRouter(dependencies=[Depends(require_principal), Depends(verify_csrf)])
    limiter = pin_limiter or DualDimensionRateLimiter(
        ip_max_attempts=10, username_max_attempts=5, window_seconds=300.0
    )

    @router.get("/api/children/{child_id}/daily-plan")
    def get_child_daily_plan(principal: PrincipalDep, child_id: str) -> DailyPlanDTO:
        try:
            return build_daily_plan(
                db_path=db_path,
                repo=repo,
                stars_store=stars_store,
                user_id=principal.user_id,
                child_id=child_id,
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @router.get("/api/children/{child_id}/sticker-album")
    def get_child_sticker_album(principal: PrincipalDep, child_id: str) -> StickerAlbumDTO:
        try:
            return achievement_store.get_album(principal.user_id, child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @router.put("/api/children/{child_id}/sticker-board")
    def save_child_sticker_board(
        principal: PrincipalDep, child_id: str, req: SaveStickerBoardReq
    ) -> StickerAlbumDTO:
        try:
            return achievement_store.save_board(principal.user_id, child_id, req)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except LockedAssetError as exc:
            raise HTTPException(status_code=403, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    @router.post("/api/coplay/rounds", status_code=201)
    def create_coplay_round(principal: PrincipalDep, req: CreateCoPlayRoundReq) -> dict[str, object]:
        if req.teacher_id == req.learner_id:
            raise HTTPException(status_code=422, detail="小老师和小达人需要选择两位不同的宝贝哦")
        try:
            _ = repo.get_child(principal.user_id, req.teacher_id)
            learner = repo.get_child(principal.user_id, req.learner_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        rng = random.SystemRandom()
        if req.kind == "vocab":
            correct_id, payload = _build_vocab_challenge(learner.english_stage, req.exclude_id, rng)
        else:
            correct_id, payload = _build_number_challenge(
                learner.age_years, learner.math_stage, req.exclude_id, rng
            )
        round_id = coplay_store.create_round(
            principal.user_id,
            teacher_id=req.teacher_id,
            learner_id=req.learner_id,
            kind=req.kind,
            correct_choice_id=correct_id,
        )
        return {
            "round_id": round_id,
            "teacher_id": req.teacher_id,
            "learner_id": req.learner_id,
            **payload,
        }

    @router.post("/api/coplay/rounds/{round_id}/answer")
    def answer_coplay_round(
        principal: PrincipalDep, round_id: str, req: AnswerCoPlayRoundReq
    ) -> CoPlayAnswerResult:
        try:
            return coplay_store.answer_round(
                principal.user_id,
                round_id=round_id,
                choice_id=req.choice_id,
                stars_store=stars_store,
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    @router.get("/api/coplay/family-wishes")
    def get_family_wishes(principal: PrincipalDep) -> FamilyWishesBundle:
        return coplay_store.get_family_wishes(principal.user_id)

    @router.post("/api/parent/family-wishes", status_code=201)
    def create_family_wish(
        principal: PrincipalDep, req: CreateFamilyWishReq, request: Request
    ) -> dict[str, object]:
        require_parent_pin_if_locked(
            parent_settings=parent_settings,
            pin_limiter=limiter,
            request=request,
            user_id=principal.user_id,
            trusted_proxy_ips=trusted_proxy_ips,
            detail="已开启家长门禁，创建全家大心愿请先验证家长 PIN",
        )
        try:
            wish = coplay_store.create_family_wish(
                principal.user_id,
                title_zh=req.title_zh,
                target_stars=req.target_stars,
                icon_key=req.icon_key,
            )
            bundle = coplay_store.get_family_wishes(principal.user_id)
            return {"wish": wish, "bundle": bundle}
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    @router.delete("/api/parent/family-wishes/{wish_id}")
    def delete_family_wish(
        principal: PrincipalDep, wish_id: str, request: Request
    ) -> dict[str, bool]:
        require_parent_pin_if_locked(
            parent_settings=parent_settings,
            pin_limiter=limiter,
            request=request,
            user_id=principal.user_id,
            trusted_proxy_ips=trusted_proxy_ips,
            detail="已开启家长门禁，删除全家大心愿请先验证家长 PIN",
        )
        try:
            coplay_store.delete_family_wish(principal.user_id, wish_id)
            return {"deleted": True}
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @router.post("/api/parent/family-wishes/{wish_id}/redeem")
    def redeem_family_wish(
        principal: PrincipalDep,
        wish_id: str,
        request: Request,
        req: RedeemFamilyWishReq | None = None,
    ) -> dict[str, object]:
        require_parent_pin_if_locked(
            parent_settings=parent_settings,
            pin_limiter=limiter,
            request=request,
            user_id=principal.user_id,
            pin=req.parent_pin if req else "",
            trusted_proxy_ips=trusted_proxy_ips,
            detail="已开启家长门禁，兑现全家大心愿请先验证家长 PIN",
        )
        try:
            wish, bundle, deductions = coplay_store.redeem_family_wish(principal.user_id, wish_id)
            return {"wish": wish, "bundle": bundle, "deductions": deductions}
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except InsufficientStarsError as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc

    return router

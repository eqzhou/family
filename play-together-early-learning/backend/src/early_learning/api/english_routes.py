"""English Phonics Lab, Sight Words & AI Forest Mini-Theater API routes."""

from __future__ import annotations

from collections.abc import Callable

from early_learning.api.auth_deps import require_principal, verify_csrf
from early_learning.api.auth_routes import PrincipalDep
from early_learning.english_engine.roleplay_theater import (
    ROLEPLAY_SCENARIOS,
    evaluate_roleplay_turn,
)
from early_learning.quota_gateway import QuotaGateway
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from qinzi_hub.domain.models import LearningAttempt
from qinzi_hub.repository.sqlite_repo import LearnerRepository
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.time_utils import app_today


class RoleplayHistoryTurn(BaseModel):
    role: str = Field(default="child", max_length=16)
    text: str = Field(default="", max_length=160)


class RoleplayReplyReq(BaseModel):
    scenario_id: str = Field(min_length=1, max_length=64)
    child_utterance: str = Field(min_length=1, max_length=160)
    act_number: int = Field(default=1, ge=1, le=4)
    history: list[RoleplayHistoryTurn] = Field(default_factory=list, max_length=12)


class RecordEnglishLabReq(BaseModel):
    skill_id: str = Field(min_length=1, max_length=64)
    correct: bool = True
    attempt_number: int = Field(default=1, ge=1, le=100)
    detail_note: str = Field(default="", max_length=300)


def build_english_router(
    *,
    repo: LearnerRepository,
    gateway_for_user: Callable[[str], QuotaGateway],
    stars_store: StarsRepository | None = None,
) -> APIRouter:
    """Create APIRouter for the Forest Roleplay Theater and Phonics/Toddler English Labs."""
    router = APIRouter(dependencies=[Depends(require_principal), Depends(verify_csrf)])

    @router.get("/api/english/roleplay/scenarios")
    def list_roleplay_scenarios(principal: PrincipalDep):
        return {"scenarios": list(ROLEPLAY_SCENARIOS)}

    @router.post("/api/english/{child_id}/roleplay/reply")
    def submit_roleplay_reply(principal: PrincipalDep, child_id: str, req: RoleplayReplyReq):
        try:
            child = repo.get_child(principal.user_id, child_id)
            reply = evaluate_roleplay_turn(
                gateway=gateway_for_user(principal.user_id),
                scenario_id=req.scenario_id,
                child_utterance=req.child_utterance,
                child_name=child.display_name,
                act_number=req.act_number,
                history=[(h.role, h.text) for h in req.history[-6:]],
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

        mastery = repo.record_attempt(
            principal.user_id,
            LearningAttempt(
                child_id=child.id,
                domain="english",
                skill_id="roleplay_theater",
                correct=True,
                attempt_number=1,
                detail_note=f"{req.scenario_id}: {req.child_utterance[:60]}",
            ),
        )
        stars_earned = 0
        if stars_store is not None:
            today_str = app_today().isoformat()
            act_award = stars_store.award_stars(
                principal.user_id,
                child.id,
                delta=1,
                source="forest_theater",
                source_key=f"theater:{req.scenario_id}:{today_str}:act:{req.act_number}",
                reason_zh=f"森林小剧场第 {req.act_number} 幕登台对话",
            )
            stars_earned += act_award.delta_applied
            if reply.show_completed:
                fin_award = stars_store.award_stars(
                    principal.user_id,
                    child.id,
                    delta=3,
                    source="forest_theater",
                    source_key=f"theater:{req.scenario_id}:{today_str}:finale",
                    reason_zh="完成森林舞台剧三幕谢幕",
                )
                stars_earned += fin_award.delta_applied
        return {"reply": reply, "mastery": mastery, "stars_earned": stars_earned}

    @router.post("/api/english/{child_id}/lab/record")
    def record_english_lab_practice(
        principal: PrincipalDep, child_id: str, req: RecordEnglishLabReq
    ):
        try:
            _ = repo.get_child(principal.user_id, child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

        updated = repo.record_attempt(
            principal.user_id,
            LearningAttempt(
                child_id=child_id,
                domain="english",
                skill_id=req.skill_id,
                correct=req.correct,
                attempt_number=req.attempt_number,
                detail_note=req.detail_note[:120],
            ),
        )
        return {"mastery": updated}

    return router

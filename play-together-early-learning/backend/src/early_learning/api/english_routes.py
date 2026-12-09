"""English Phonics Lab, Sight Words & AI Forest Mini-Theater API routes."""

from __future__ import annotations

from early_learning.english_engine.roleplay_theater import (
    ROLEPLAY_SCENARIOS,
    evaluate_roleplay_turn,
)
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from qinzi_hub.domain.models import LearningAttempt
from qinzi_hub.gateway.llm_gateway import LLMGateway
from qinzi_hub.repository.sqlite_repo import LearnerRepository


class RoleplayHistoryTurn(BaseModel):
    role: str = Field(default="child", max_length=16)
    text: str = Field(default="", max_length=160)


class RoleplayReplyReq(BaseModel):
    scenario_id: str
    child_utterance: str = Field(min_length=1, max_length=160)
    act_number: int = Field(default=1, ge=1, le=4)
    history: list[RoleplayHistoryTurn] = Field(default_factory=list, max_length=12)


class RecordEnglishLabReq(BaseModel):
    skill_id: str
    correct: bool = True
    attempt_number: int = Field(default=1, ge=1)
    detail_note: str = ""


def build_english_router(
    *,
    repo: LearnerRepository,
    gateway: LLMGateway,
) -> APIRouter:
    """Create APIRouter for the Forest Roleplay Theater and Phonics/Toddler English Labs."""
    router = APIRouter()

    @router.get("/api/english/roleplay/scenarios")
    def list_roleplay_scenarios():
        return {"scenarios": list(ROLEPLAY_SCENARIOS)}

    @router.post("/api/english/{child_id}/roleplay/reply")
    def submit_roleplay_reply(child_id: str, req: RoleplayReplyReq):
        try:
            child = repo.get_child(child_id)
            reply = evaluate_roleplay_turn(
                gateway=gateway,
                scenario_id=req.scenario_id,
                child_utterance=req.child_utterance,
                child_name=child.display_name,
                act_number=req.act_number,
                history=[(h.role, h.text) for h in req.history[-6:]],
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

        mastery = repo.record_attempt(
            LearningAttempt(
                child_id=child.id,
                domain="english",
                skill_id="roleplay_theater",
                correct=True,
                attempt_number=1,
                detail_note=f"{req.scenario_id}: {req.child_utterance[:60]}",
            )
        )
        return {"reply": reply, "mastery": mastery}

    @router.post("/api/english/{child_id}/lab/record")
    def record_english_lab_practice(child_id: str, req: RecordEnglishLabReq):
        try:
            _ = repo.get_child(child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

        updated = repo.record_attempt(
            LearningAttempt(
                child_id=child_id,
                domain="english",
                skill_id=req.skill_id,
                correct=req.correct,
                attempt_number=req.attempt_number,
                detail_note=req.detail_note[:120],
            )
        )
        return {"mastery": updated}

    return router

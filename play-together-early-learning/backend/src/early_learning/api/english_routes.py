"""English Phonics Lab, Sight Words & AI Forest Mini-Theater API routes."""

from __future__ import annotations

from collections.abc import Callable

from early_learning.api.auth_deps import require_principal, verify_csrf
from early_learning.api.auth_routes import PrincipalDep
from early_learning.curriculum.catalog import VOCAB_BY_ID
from early_learning.english_engine.roleplay_catalog import RoleplayScenario, StageTheme
from early_learning.english_engine.roleplay_theater import (
    ROLEPLAY_SCENARIOS,
    SCENARIOS_BY_ID,
    evaluate_roleplay_turn,
)
from early_learning.english_engine.theater_collection_store import (
    TheaterCollectionStore,
)
from early_learning.english_engine.theater_custom_catalog import (
    GoalKey,
    HeroKey,
    build_custom_scenario,
    build_role_swap_act_prompts,
)
from early_learning.orchestrator.insights import PHONICS_SKILL_TITLES_ZH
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
    prior_choices: list[str] = Field(default_factory=list, max_length=8)
    role_swap: bool = False
    collected_props: list[str] = Field(default_factory=list, max_length=12)
    custom_scenario: RoleplayScenario | None = None


class CustomTheaterReq(BaseModel):
    hero_icon: HeroKey = "rabbit"
    setting_theme: StageTheme = "meadow"
    goal_key: GoalKey = "picnic"
    hero_title_zh: str = Field(default="", max_length=12)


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
    theater_collection_store: TheaterCollectionStore | None = None,
) -> APIRouter:
    """Create APIRouter for the Forest Roleplay Theater and Phonics/Toddler English Labs."""
    router = APIRouter(dependencies=[Depends(require_principal), Depends(verify_csrf)])

    @router.get("/api/english/roleplay/scenarios")
    def list_roleplay_scenarios(principal: PrincipalDep):
        return {"scenarios": list(ROLEPLAY_SCENARIOS)}

    @router.post("/api/english/roleplay/custom")
    def create_custom_theater(principal: PrincipalDep, req: CustomTheaterReq):
        scenario = build_custom_scenario(
            hero_icon=req.hero_icon,
            setting_theme=req.setting_theme,
            goal_key=req.goal_key,
            hero_title_zh=req.hero_title_zh,
        )
        return {"scenario": scenario}

    @router.get("/api/english/roleplay/scenarios/{scenario_id}/role-swap-opening")
    def get_role_swap_opening(principal: PrincipalDep, scenario_id: str):
        sc = SCENARIOS_BY_ID.get(scenario_id)
        if sc is None:
            raise HTTPException(status_code=404, detail="Unknown scenario_id")
        prompt_en, replies = build_role_swap_act_prompts(sc, 1)
        return {"prompt_en": prompt_en, "quick_replies": replies}

    @router.get("/api/theater/{child_id}/collection")
    def get_theater_collection(principal: PrincipalDep, child_id: str):
        try:
            _ = repo.get_child(principal.user_id, child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        if theater_collection_store is None:
            return {
                "completed_show_ids": [],
                "unlocked_badges": [],
                "collected_props": [],
                "total_plays": 0,
                "role_swap_count": 0,
                "recent_playbills": [],
            }
        return theater_collection_store.get_collection(principal.user_id, child_id)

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
                child_age_years=child.age_years,
                english_stage=child.english_stage,
                prior_choices=req.prior_choices,
                role_swap=req.role_swap,
                custom_scenario=req.custom_scenario,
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
        # Feed recognized CORE_VOCAB words back into the shared vocab wall exposure log.
        for word_id in reply.matched_vocab_ids:
            repo.record_word_listen(principal.user_id, child.id, word_id)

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

        collection = None
        if reply.show_completed and theater_collection_store is not None:
            scenario_obj = (
                req.custom_scenario
                if (req.custom_scenario is not None and req.custom_scenario.id == req.scenario_id)
                else SCENARIOS_BY_ID.get(req.scenario_id)
            )
            title_zh = scenario_obj.title_zh if scenario_obj else req.scenario_id
            badge_zh = scenario_obj.finale_badge_zh if scenario_obj else "森林剧场小演员"
            props = [*req.collected_props]
            if reply.stage_prop_icon and reply.stage_prop_icon not in props:
                props.append(reply.stage_prop_icon)
            collection = theater_collection_store.record_completion(
                user_id=principal.user_id,
                child_id=child.id,
                show_id=req.scenario_id,
                title_zh=title_zh,
                badge_zh=badge_zh,
                props=props,
                choices_summary=[*req.prior_choices, req.child_utterance],
                role_swap=req.role_swap,
            )

        return {
            "reply": reply,
            "mastery": mastery,
            "stars_earned": stars_earned,
            "collection": collection,
        }

    _allowed_eng_skills = frozenset(
        set(VOCAB_BY_ID)
        | set(PHONICS_SKILL_TITLES_ZH)
        | {
            "toddler_en_chant",
            "toddler_en_listen",
            "roleplay_theater",
            "a", "and", "are", "bat", "big", "bin", "can", "fan", "fed", "fin",
            "fun", "go", "have", "hit", "hug", "in", "is", "like", "little", "love",
            "mat", "mop", "on", "pan", "pin", "play", "see", "sit", "the", "to",
            "top", "up", "wig", "with",
        }
    )

    @router.post("/api/english/{child_id}/lab/record")
    def record_english_lab_practice(
        principal: PrincipalDep, child_id: str, req: RecordEnglishLabReq
    ):
        try:
            _ = repo.get_child(principal.user_id, child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        sid = req.skill_id.strip()
        if sid not in _allowed_eng_skills:
            raise HTTPException(status_code=422, detail="不支持的英语练习技能编号")

        updated = repo.record_attempt(
            principal.user_id,
            LearningAttempt(
                child_id=child_id,
                domain="english",
                skill_id=sid,
                correct=req.correct,
                attempt_number=req.attempt_number,
                detail_note=req.detail_note[:120],
            ),
        )
        return {"mastery": updated}

    return router

"""FastAPI router for Number Sense Lab challenges & mastery recording."""

from __future__ import annotations

from early_learning.api.auth_deps import require_principal, verify_csrf
from early_learning.api.auth_routes import PrincipalDep
from early_learning.math_engine.generator import build_problem
from early_learning.math_engine.models import MathProblem
from early_learning.orchestrator.insights import SUPPORTED_MATH_SKILLS
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from qinzi_hub.domain.models import ChildProfile, LearningAttempt
from qinzi_hub.repository.sqlite_repo import LearnerRepository


class RecordMathLabReq(BaseModel):
    skill_id: str = Field(min_length=1, max_length=64)
    correct: bool = True
    attempt_number: int = Field(default=1, ge=1, le=100)
    detail_note: str = Field(default="", max_length=300)


LAB_SKILL_MAP: dict[str, str] = {
    "flash": "flash_subitize",
    "number_line": "number_line_hop",
    "plate_split": "plate_split",
    "compare_diff": "compare_diff",
    "mini_shop": "mini_shop_coins",
}

LEVEL_THREE_LABS = frozenset({"flash", "plate_split"})


def recommend_lab_difficulty(child: ChildProfile, lab: str) -> int:
    """Recommend default Number Sense Lab difficulty from child's math_stage & age_years."""
    if child.math_stage == "M0" or child.age_years < 4.5:
        return 1
    if child.math_stage in ("M2", "M3") and lab in LEVEL_THREE_LABS:
        return 3
    if child.math_stage in ("M1", "M2", "M3"):
        return 2
    return 1


def build_math_lab_router(*, repo: LearnerRepository) -> APIRouter:
    """Create APIRouter for Number Sense Lab challenge generation and recording."""
    router = APIRouter(dependencies=[Depends(require_principal), Depends(verify_csrf)])

    @router.get("/api/math-labs/{child_id}/challenge")
    def get_math_lab_challenge(
        principal: PrincipalDep,
        child_id: str,
        lab: str = "flash",
        difficulty: int | None = Query(default=None, ge=1, le=3),
        exclude_answer: str = Query(default="", max_length=16),
        exclude_icon: str = Query(default="", max_length=32),
        compare_kind: str = Query(default="", max_length=24),
    ) -> MathProblem:
        try:
            child = repo.get_child(principal.user_id, child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        skill_id = LAB_SKILL_MAP.get(lab)
        if skill_id is None:
            raise HTTPException(status_code=400, detail=f"未知数感实验模块: {lab}")
        recommended = recommend_lab_difficulty(child, lab)
        max_diff = 3 if lab in LEVEL_THREE_LABS else 2
        resolved_diff = recommended if difficulty is None else max(1, min(max_diff, difficulty))
        prob = build_problem(
            skill_id=skill_id,
            difficulty=resolved_diff,
            exclude_answer=exclude_answer.strip(),
            exclude_icon=exclude_icon.strip(),
            compare_kind=compare_kind.strip(),
        )
        return prob.model_copy(update={"recommended_difficulty": recommended})

    @router.post("/api/math-labs/{child_id}/record")
    def record_math_lab_practice(
        principal: PrincipalDep, child_id: str, req: RecordMathLabReq
    ) -> dict[str, object]:
        try:
            _ = repo.get_child(principal.user_id, child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        sid = req.skill_id.strip()
        if sid not in SUPPORTED_MATH_SKILLS:
            raise HTTPException(status_code=422, detail="不支持的数学技能编号")
        updated = repo.record_attempt(
            principal.user_id,
            LearningAttempt(
                child_id=child_id,
                domain="math",
                skill_id=sid,
                correct=req.correct,
                attempt_number=req.attempt_number,
                detail_note=req.detail_note[:120],
            ),
        )
        return {"mastery": updated}

    return router

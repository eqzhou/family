"""Printable worksheet retrieval and completion check-in endpoints."""

from __future__ import annotations

import re
from datetime import date
from typing import Annotated

from early_learning.api.auth_deps import require_principal, verify_csrf
from early_learning.api.auth_routes import PrincipalDep
from early_learning.api.schemas import CompletePrintableReq
from early_learning.curriculum.catalog import MATH_SKILL_TITLES_ZH, VOCAB_BY_ID
from early_learning.orchestrator.models import PrintableSubject, PrintableWorksheetDTO
from early_learning.orchestrator.session import LearningSessionOrchestrator
from fastapi import APIRouter, Depends, HTTPException, Query
from qinzi_hub.domain.models import LearningAttempt
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.time_utils import app_today

_ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def _normalize_worksheet_date(raw: str) -> str:
    cleaned = raw.strip()
    if not cleaned:
        return app_today().isoformat()
    if not _ISO_DATE_RE.fullmatch(cleaned):
        raise ValueError("日期格式需为 YYYY-MM-DD")
    return date.fromisoformat(cleaned).isoformat()


def build_printable_router(
    *,
    repo: SQLiteLearnerRepository,
    orchestrator: LearningSessionOrchestrator,
    stars_store: StarsRepository | None = None,
) -> APIRouter:
    """Create authenticated printable worksheet & check-in routes."""
    router = APIRouter(dependencies=[Depends(require_principal), Depends(verify_csrf)])

    @router.get("/api/printable/{child_id}")
    def get_printable_worksheet(
        principal: PrincipalDep,
        child_id: str,
        seed: Annotated[int | None, Query(ge=0, le=2147483647)] = None,
        subject: PrintableSubject = "both",
        difficulty: Annotated[int, Query(ge=1, le=2)] = 1,
        weak_only: bool = False,
    ) -> PrintableWorksheetDTO:
        try:
            return orchestrator.get_printable_worksheet(
                principal.user_id,
                child_id,
                seed=seed,
                subject=subject,
                difficulty=difficulty,
                weak_only=weak_only,
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @router.post("/api/children/{child_id}/printable/complete")
    def complete_printable_worksheet(
        principal: PrincipalDep, child_id: str, req: CompletePrintableReq
    ) -> dict[str, object]:
        try:
            repo.get_child(principal.user_id, child_id)
            sheet_date = _normalize_worksheet_date(req.worksheet_date)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

        awarded = False
        duplicate = False
        capped = False
        stars_earned = 0
        summary = None
        if stars_store is not None:
            award = stars_store.award_stars(
                principal.user_id,
                child_id,
                delta=3,
                source="printable_worksheet",
                source_key=f"printable:{sheet_date}:{req.seed}",
                reason_zh="完成纸面练习打卡",
                apply_daily_cap=True,
            )
            awarded = award.awarded
            duplicate = award.duplicate
            capped = award.capped
            stars_earned = award.delta_applied
            summary = award.summary

        recorded: list[str] = []
        if awarded and req.skill_ids:
            seen: set[str] = set()
            for raw_id in req.skill_ids:
                sid = raw_id.strip()
                if not sid or sid in seen:
                    continue
                seen.add(sid)
                if sid in MATH_SKILL_TITLES_ZH:
                    repo.record_attempt(
                        principal.user_id,
                        LearningAttempt(
                            child_id=child_id,
                            domain="math",
                            skill_id=sid,
                            correct=True,
                            attempt_number=1,
                            detail_note="纸面练习打卡",
                        ),
                    )
                    recorded.append(sid)
                elif sid in VOCAB_BY_ID:
                    repo.record_word_listen(principal.user_id, child_id, sid)
                    recorded.append(sid)

        return {
            "awarded": awarded,
            "duplicate": duplicate,
            "capped": capped,
            "stars_earned": stars_earned,
            "worksheet_date": sheet_date,
            "seed": req.seed,
            "practiced_skills": recorded,
            "summary": summary,
        }

    return router

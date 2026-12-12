"""Content & Storybook API router (Visual Word Bank + Illustrated Storybooks)."""

from __future__ import annotations

from collections.abc import Callable
from pathlib import Path
from threading import Lock

from early_learning.agents.storybook_studio import (
    fill_storybook_images,
    generate_illustrated_storybook,
    repaint_storybook_page,
)
from early_learning.api.auth_deps import require_principal, verify_csrf
from early_learning.api.auth_routes import PrincipalDep
from early_learning.api.schemas import FillMissingReq, RepaintReq
from early_learning.artwork import (
    DrawingCreationError,
    remove_owned_drawing_file,
)
from early_learning.curriculum.catalog import CORE_VOCAB, VOCAB_BY_ID
from early_learning.math_engine.generator import build_problem
from early_learning.math_engine.models import MathProblem
from early_learning.quota_gateway import QuotaGateway
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from qinzi_hub.domain.models import IllustratedStorybook, LearningAttempt
from qinzi_hub.repository.sqlite_repo import LearnerRepository
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.repository.storybook_store import StorybookRepository


class CreateStorybookReq(BaseModel):
    child_id: str = Field(min_length=1, max_length=64)
    protagonist: str = Field(default="", max_length=160)
    setting: str = Field(default="", max_length=160)
    theme: str = Field(default="", max_length=120)
    custom_idea: str = Field(default="", max_length=2000)
    wait_for_images: bool = False


class PracticeWordReq(BaseModel):
    word_id: str = Field(min_length=1, max_length=64)


class RecordMathLabReq(BaseModel):
    skill_id: str = Field(min_length=1, max_length=64)
    correct: bool = True
    attempt_number: int = Field(default=1, ge=1, le=100)
    detail_note: str = Field(default="", max_length=300)


_LAB_SKILL_MAP: dict[str, str] = {
    "flash": "flash_subitize",
    "number_line": "number_line_hop",
    "plate_split": "plate_split",
    "compare_diff": "compare_diff",
    "mini_shop": "mini_shop_coins",
}


def build_content_router(
    *,
    repo: LearnerRepository,
    book_store: StorybookRepository,
    gateway_for_user: Callable[[str], QuotaGateway],
    drawings_dir: Path,
    stars_store: StarsRepository | None = None,
) -> APIRouter:
    """Create APIRouter for the Visual Word Bank and Illustrated Storybooks."""
    # Single-worker guard for the short read-and-mark illustrating claim; image rendering runs outside.
    fill_lock = Lock()
    router = APIRouter(dependencies=[Depends(require_principal), Depends(verify_csrf)])

    @router.get("/api/vocab/{child_id}")
    def get_child_vocab_wall(principal: PrincipalDep, child_id: str) -> dict[str, object]:
        try:
            _ = repo.get_child(principal.user_id, child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        mastery_map = {
            m.skill_id: m for m in repo.list_mastery(principal.user_id, child_id, domain="english")
        }
        items = []
        for w in CORE_VOCAB:
            rec = mastery_map.get(w.id)
            items.append(
                {
                    "id": w.id,
                    "word": w.word,
                    "category": w.category,
                    "stage": w.stage,
                    "icon_key": w.icon_key,
                    "color_hex": w.color_hex,
                    "phonics_sound": w.phonics_sound,
                    "cvc_letters": list(w.cvc_letters) if w.cvc_letters else [],
                    "mastery_level": rec.level if rec else 0,
                    "practiced_count": rec.total_attempts + rec.listen_count if rec else 0,
                }
            )
        return {"words": items}

    @router.post("/api/vocab/{child_id}/practice")
    def record_vocab_practice(
        principal: PrincipalDep, child_id: str, req: PracticeWordReq
    ) -> dict[str, object]:
        try:
            _ = repo.get_child(principal.user_id, child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        word_id = req.word_id.strip().lower()
        if word_id not in VOCAB_BY_ID:
            raise HTTPException(status_code=404, detail="未知单词")
        updated = repo.record_word_listen(principal.user_id, child_id, word_id)
        return {
            "mastery": updated,
            "practiced_count": updated.listen_count + updated.total_attempts,
        }

    @router.post("/api/storybooks/generate")
    def create_storybook(principal: PrincipalDep, req: CreateStorybookReq) -> IllustratedStorybook:
        try:
            child = repo.get_child(principal.user_id, req.child_id)
            gateway_for_user(principal.user_id).preflight_image()
            book = generate_illustrated_storybook(
                user_id=principal.user_id,
                repo=repo,
                book_store=book_store,
                gateway=gateway_for_user(principal.user_id),
                child=child,
                protagonist=req.protagonist,
                setting=req.setting,
                theme=req.theme,
                custom_idea=req.custom_idea,
                drawings_dir=drawings_dir,
                background_render=not req.wait_for_images,
            )
            if stars_store is not None:
                stars_store.award_stars(
                    principal.user_id,
                    child.id,
                    delta=2,
                    source="storybook_create",
                    source_key=f"storybook:create:{book.id}",
                    reason_zh=f"创作绘本《{book.title_zh}》",
                )
            return book
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except DrawingCreationError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @router.get("/api/storybooks/{child_id}")
    def list_storybooks(principal: PrincipalDep, child_id: str) -> list[IllustratedStorybook]:
        try:
            _ = repo.get_child(principal.user_id, child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        return book_store.list_books(principal.user_id, child_id)

    @router.get("/api/storybooks/{child_id}/{book_id}")
    def get_storybook_detail(
        principal: PrincipalDep, child_id: str, book_id: str
    ) -> IllustratedStorybook:
        found = book_store.get_book(principal.user_id, child_id, book_id)
        if found is None:
            raise HTTPException(status_code=404, detail="未找到该绘本")
        return found

    @router.post("/api/storybooks/{child_id}/{book_id}/fill-missing")
    def fill_missing(
        principal: PrincipalDep, child_id: str, book_id: str, req: FillMissingReq | None = None
    ) -> IllustratedStorybook:
        repo.get_child(principal.user_id, child_id)
        gateway = gateway_for_user(principal.user_id)
        with fill_lock:
            book = book_store.get_book(principal.user_id, child_id, book_id)
            if book is None:
                raise HTTPException(404, detail="未找到该绘本")
            if all(p.image_url for p in book.pages):
                finished = book_store.finish_illustrating(principal.user_id, child_id, book_id)
                if finished is None:
                    raise HTTPException(404, detail="未找到该绘本")
                return finished
            if book.status == "illustrating":
                return book
            gateway.preflight_image()
            marked = book_store.mark_illustrating(principal.user_id, child_id, book_id)
        if marked is None:
            raise HTTPException(404, detail="未找到该绘本")
        try:
            return fill_storybook_images(
                user_id=principal.user_id,
                book=marked,
                book_store=book_store,
                gateway=gateway,
                drawings_dir=drawings_dir,
                background_render=not (req and req.wait_for_images),
            )
        except DrawingCreationError as exc:
            raise HTTPException(502, detail=str(exc)) from exc

    @router.post("/api/storybooks/{child_id}/{book_id}/pages/{page_number}/repaint")
    def repaint_page(
        principal: PrincipalDep,
        child_id: str,
        book_id: str,
        page_number: int,
        req: RepaintReq | None = None,
    ) -> IllustratedStorybook:
        try:
            return repaint_storybook_page(
                user_id=principal.user_id,
                book_store=book_store,
                gateway=gateway_for_user(principal.user_id),
                child_id=child_id,
                book_id=book_id,
                page_number=page_number,
                drawings_dir=drawings_dir,
                instruction=req.instruction if req else "",
            )
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except DrawingCreationError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @router.delete("/api/storybooks/{child_id}/{book_id}")
    def delete_storybook(principal: PrincipalDep, child_id: str, book_id: str) -> dict[str, object]:
        repo.get_child(principal.user_id, child_id)
        existing = book_store.delete_book(principal.user_id, child_id, book_id)
        if existing is None:
            raise HTTPException(404, detail="未找到该绘本")
        for pg in existing.pages:
            remove_owned_drawing_file(
                drawings_dir,
                pg.image_url,
                user_id=principal.user_id,
                allow_legacy_root=principal.is_legacy_owner,
            )
        return {"deleted": True}

    @router.get("/api/math-labs/{child_id}/challenge")
    def get_math_lab_challenge(
        principal: PrincipalDep,
        child_id: str,
        lab: str = "flash",
        difficulty: int = 1,
        exclude_answer: str = Query(default="", max_length=16),
        exclude_icon: str = Query(default="", max_length=32),
    ) -> MathProblem:
        try:
            _ = repo.get_child(principal.user_id, child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        skill_id = _LAB_SKILL_MAP.get(lab)
        if skill_id is None:
            raise HTTPException(status_code=400, detail=f"未知数感实验模块: {lab}")
        return build_problem(
            skill_id=skill_id,
            difficulty=max(1, min(2, difficulty)),
            exclude_answer=exclude_answer.strip(),
            exclude_icon=exclude_icon.strip(),
        )

    @router.post("/api/math-labs/{child_id}/record")
    def record_math_lab_practice(
        principal: PrincipalDep, child_id: str, req: RecordMathLabReq
    ) -> dict[str, object]:
        try:
            _ = repo.get_child(principal.user_id, child_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        updated = repo.record_attempt(
            principal.user_id,
            LearningAttempt(
                child_id=child_id,
                domain="math",
                skill_id=req.skill_id,
                correct=req.correct,
                attempt_number=req.attempt_number,
                detail_note=req.detail_note[:120],
            ),
        )
        return {"mastery": updated}

    return router

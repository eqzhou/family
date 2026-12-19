"""Co-creation storybook editing (PATCH) and sequel generation routes."""

from __future__ import annotations

from collections.abc import Callable
from pathlib import Path

from early_learning.agents.storybook_edit import StorybookPatchReq, apply_storybook_patch
from early_learning.agents.storybook_studio import generate_storybook_sequel
from early_learning.api.auth_deps import require_principal, verify_csrf
from early_learning.api.auth_routes import PrincipalDep
from early_learning.artwork import DrawingCreationError, remove_owned_drawing_file
from early_learning.quota_gateway import QuotaGateway
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from qinzi_hub.domain.models import IllustratedStorybook
from qinzi_hub.repository.sqlite_repo import LearnerRepository
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.repository.storybook_store import StorybookRepository


class CreateSequelReq(BaseModel):
    custom_idea: str = Field(default="", max_length=600)
    wait_for_images: bool = False


def build_storybook_extra_router(
    *,
    repo: LearnerRepository,
    book_store: StorybookRepository,
    gateway_for_user: Callable[[str], QuotaGateway],
    drawings_dir: Path,
    stars_store: StarsRepository | None = None,
) -> APIRouter:
    """Create PATCH /api/storybooks/{book_id} and POST /api/storybooks/{book_id}/sequel."""
    router = APIRouter(dependencies=[Depends(require_principal), Depends(verify_csrf)])

    @router.patch("/api/storybooks/{book_id}")
    def patch_storybook(
        principal: PrincipalDep,
        book_id: str,
        req: StorybookPatchReq,
    ) -> IllustratedStorybook:
        try:
            saved, removed_urls = book_store.patch_book_atomic(
                principal.user_id,
                book_id,
                lambda existing: apply_storybook_patch(existing, req),
            )
        except RuntimeError as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except KeyError as exc:
            raise HTTPException(status_code=404, detail="未找到该绘本") from exc

        for url in removed_urls:
            remove_owned_drawing_file(
                drawings_dir,
                url,
                user_id=principal.user_id,
                allow_legacy_root=principal.is_legacy_owner,
            )
        return saved

    @router.post("/api/storybooks/{book_id}/sequel")
    def create_sequel(
        principal: PrincipalDep,
        book_id: str,
        req: CreateSequelReq | None = None,
    ) -> IllustratedStorybook:
        parent_book = book_store.get_book_by_id(principal.user_id, book_id)
        if parent_book is None:
            raise HTTPException(status_code=404, detail="未找到该绘本")
        try:
            gateway = gateway_for_user(principal.user_id)
            gateway.preflight_image()
            sequel = generate_storybook_sequel(
                user_id=principal.user_id,
                repo=repo,
                book_store=book_store,
                gateway=gateway,
                parent_book=parent_book,
                custom_idea=req.custom_idea if req else "",
                drawings_dir=drawings_dir,
                background_render=not (req and req.wait_for_images),
            )
            if stars_store is not None:
                stars_store.award_stars(
                    principal.user_id,
                    parent_book.child_id,
                    delta=2,
                    source="storybook_create",
                    source_key=f"storybook:create:{sequel.id}",
                    reason_zh=f"续写绘本《{sequel.title_zh}》",
                )
            return sequel
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except DrawingCreationError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    return router

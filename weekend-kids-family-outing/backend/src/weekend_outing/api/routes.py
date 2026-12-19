"""Reusable Weekend Outing (周末亲子) API router mountable standalone or in the family hub."""

from __future__ import annotations

from collections.abc import Callable
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from qinzi_hub.domain.auth import Principal
from qinzi_hub.gateway.llm_gateway import LLMGateway
from qinzi_hub.repository.media_store import MediaStore, MediaValidationError
from qinzi_hub.repository.sqlite_repo import LearnerRepository
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.time_utils import app_today

from weekend_outing.domain import (
    CompleteOutingPlanReq,
    CreateOutingPlaceReq,
    CreateOutingPlanReq,
    CreatePackingTemplateReq,
    GenerateOutingPlanReq,
    OutingPackingTemplate,
    OutingPlace,
    OutingPlan,
    OutingPlanCompleteResult,
    OutingStatus,
    UpdateOutingPlaceReq,
    UpdateOutingPlanReq,
    UpdatePackingTemplateReq,
    dedupe_ids,
    validate_iso_date,
)
from weekend_outing.planner import build_packing_from_template, generate_dual_outing_plan
from weekend_outing.store import WeekendOutingStore


def build_weekend_outing_router(
    *,
    repo: LearnerRepository,
    outing_store: WeekendOutingStore,
    require_principal_dep: Callable[..., Principal],
    verify_csrf_dep: Callable[..., None],
    gateway_for_user: Callable[[str], LLMGateway] | None = None,
    stars_store: StarsRepository | None = None,
    media_store: MediaStore | None = None,
) -> APIRouter:
    """Create tenant-isolated `/api/weekend-outing/*` router backed purely by `qinzi-hub` ports."""
    router = APIRouter(
        prefix="/api/weekend-outing",
        dependencies=[Depends(require_principal_dep), Depends(verify_csrf_dep)],
    )

    # --- Places ---
    @router.get("/places")
    def list_outing_places(
        setting_type: Annotated[str, Query(max_length=16)] = "",
        rain_friendly: bool | None = None,
        max_drive: Annotated[int | None, Query(ge=0, le=480)] = None,
        stroller_friendly: bool | None = None,
        q: Annotated[str, Query(max_length=60)] = "",
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> list[OutingPlace]:
        return outing_store.list_places(
            principal.user_id,
            setting_type=setting_type,
            rain_friendly=rain_friendly,
            max_drive=max_drive,
            stroller_friendly=stroller_friendly,
            q=q,
        )

    @router.post("/places", status_code=201)
    def create_outing_place(
        req: CreateOutingPlaceReq,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> OutingPlace:
        try:
            return outing_store.create_place(principal.user_id, req)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    @router.patch("/places/{place_id}")
    def update_outing_place(
        place_id: str,
        req: UpdateOutingPlaceReq,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> OutingPlace:
        try:
            return outing_store.update_place(principal.user_id, place_id, req)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    @router.delete("/places/{place_id}")
    def delete_outing_place(
        place_id: str,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> dict[str, bool]:
        if not outing_store.delete_place(principal.user_id, place_id):
            raise HTTPException(status_code=404, detail="未找到该宝藏去处")
        return {"deleted": True}

    # --- Packing Templates ---
    @router.get("/packing-templates")
    def list_packing_templates(
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> list[OutingPackingTemplate]:
        return outing_store.list_packing_templates(principal.user_id)

    @router.post("/packing-templates", status_code=201)
    def create_packing_template(
        req: CreatePackingTemplateReq,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> OutingPackingTemplate:
        try:
            return outing_store.create_packing_template(principal.user_id, req)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    @router.patch("/packing-templates/{template_id}")
    def update_packing_template(
        template_id: str,
        req: UpdatePackingTemplateReq,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> OutingPackingTemplate:
        try:
            return outing_store.update_packing_template(principal.user_id, template_id, req)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    @router.delete("/packing-templates/{template_id}")
    def delete_packing_template(
        template_id: str,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> dict[str, bool]:
        if not outing_store.delete_packing_template(principal.user_id, template_id):
            raise HTTPException(status_code=404, detail="未找到该打包模板")
        return {"deleted": True}

    # --- Plans ---
    @router.get("/plans")
    def list_outing_plans(
        status: Annotated[str, Query(max_length=16)] = "",
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> list[OutingPlan]:
        clean_status: OutingStatus | None = (
            status if status in ("planned", "completed") else None  # type: ignore[assignment]
        )
        return outing_store.list_plans(principal.user_id, status=clean_status)

    @router.get("/plans/{plan_id}")
    def get_outing_plan(
        plan_id: str,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> OutingPlan:
        try:
            return outing_store.get_plan(principal.user_id, plan_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc

    @router.post("/plans", status_code=201)
    def create_outing_plan(
        req: CreateOutingPlanReq,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> OutingPlan:
        try:
            return outing_store.create_plan(principal.user_id, req)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    @router.post("/plans/generate", status_code=201)
    def generate_outing_plan(
        req: GenerateOutingPlanReq,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> OutingPlan:
        try:
            all_children = repo.list_children(principal.user_id)
            if req.participant_child_ids:
                requested = dedupe_ids(req.participant_child_ids)
                child_map = {ch.id: ch for ch in all_children}
                missing = [cid for cid in requested if cid not in child_map]
                if missing:
                    raise KeyError("未找到参与的孩子档案")
                selected_children = [child_map[cid] for cid in requested]
            else:
                selected_children = list(all_children)
            place = (
                outing_store.get_place(principal.user_id, req.place_id)
                if req.place_id and req.place_id.strip()
                else None
            )
            template = outing_store.get_packing_template(
                principal.user_id, template_id=req.template_id, category=req.category
            )
            planned_date = validate_iso_date(req.planned_date, app_today())
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

        gateway = gateway_for_user(principal.user_id) if gateway_for_user is not None else None
        title_zh, sunny, rainy, bingo, generated_by = generate_dual_outing_plan(
            gateway=gateway,
            children=selected_children,
            category=req.category,
            place=place,
            title_hint=req.title_zh,
            drive_limit_minutes=req.drive_limit_minutes,
            needs_stroller=req.needs_stroller,
            notes_zh=req.notes_zh,
        )
        packing = build_packing_from_template(template)
        create_req = CreateOutingPlanReq(
            title_zh=title_zh,
            planned_date=planned_date,
            place_id=place.id if place else None,
            place_name_zh=place.name_zh if place else "",
            category=req.category,
            participant_child_ids=[ch.id for ch in selected_children],
            sunny_plan=sunny,
            rainy_plan=rainy,
            bingo_items=bingo,
            packing_items=packing,
        )
        if not req.save:
            return OutingPlan(
                id="preview",
                title_zh=create_req.title_zh,
                planned_date=planned_date,
                place_id=create_req.place_id,
                place_name_zh=create_req.place_name_zh,
                category=create_req.category,
                participant_child_ids=create_req.participant_child_ids,
                sunny_plan=sunny,
                rainy_plan=rainy,
                bingo_items=bingo,
                packing_items=packing,
                status="planned",
                generated_by=generated_by,
                created_at=planned_date,
                updated_at=planned_date,
            )
        return outing_store.create_plan(principal.user_id, create_req, generated_by=generated_by)

    @router.patch("/plans/{plan_id}")
    def update_outing_plan(
        plan_id: str,
        req: UpdateOutingPlanReq,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> OutingPlan:
        try:
            return outing_store.update_plan(principal.user_id, plan_id, req)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    @router.delete("/plans/{plan_id}")
    def delete_outing_plan(
        plan_id: str,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> dict[str, bool]:
        deleted, orphan_media_ids = outing_store.delete_plan_with_media(principal.user_id, plan_id)
        if not deleted:
            raise HTTPException(status_code=404, detail="未找到该出游计划")
        if media_store is not None and orphan_media_ids:
            media_store.delete_media_if_unreferenced(principal.user_id, orphan_media_ids)
        return {"deleted": True}

    @router.post("/plans/{plan_id}/complete")
    def complete_outing_plan(
        plan_id: str,
        req: CompleteOutingPlanReq,
        principal: Principal = Depends(require_principal_dep),  # noqa: B008
    ) -> OutingPlanCompleteResult:
        try:
            return outing_store.complete_plan(
                principal.user_id, plan_id, req, stars_store=stars_store
            )
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc)) from exc
        except (MediaValidationError, ValueError) as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    return router

"""Tenant-isolated SQLite store facade for Weekend Outing places, templates, and plans."""

from __future__ import annotations

import json
import sqlite3
import uuid
from contextlib import AbstractContextManager
from pathlib import Path

from qinzi_hub.repository.media_checks import register_media_reference_column
from qinzi_hub.repository.sqlite_conn import ensure_schema_initialized, open_sqlite_connection
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.time_utils import app_now, app_today

from weekend_outing.completion import (
    collect_unreferenced_media_ids_in_conn,
    execute_complete_outing_in_conn,
    validate_household_children_in_conn,
)
from weekend_outing.domain import (
    CompleteOutingPlanReq,
    CreateOutingPlaceReq,
    CreateOutingPlanReq,
    CreatePackingTemplateReq,
    GeneratedBy,
    OutingCategory,
    OutingPackingTemplate,
    OutingPlace,
    OutingPlan,
    OutingPlanCompleteResult,
    OutingStatus,
    PackingItem,
    UpdateOutingPlaceReq,
    UpdateOutingPlanReq,
    UpdatePackingTemplateReq,
    validate_iso_date,
)
from weekend_outing.places_and_templates import (
    create_place_in_conn,
    create_template_in_conn,
    list_places_in_conn,
    parse_json,
    resolve_place_in_conn,
    row_to_plan,
    row_to_template,
    update_place_in_conn,
    update_template_in_conn,
)
from weekend_outing.schema import apply_outing_schema, ensure_default_packing_templates

register_media_reference_column("outing_plans", "review_photos_json")


def cleanup_child_from_outing_plans(
    conn: sqlite3.Connection, user_id: str, child_id: str
) -> None:
    """Remove deleted child ID from household outing plan participants inside caller txn."""
    has_table = conn.execute(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='outing_plans'"
    ).fetchone()
    if not has_table:
        return
    for row in conn.execute(
        "SELECT id, participant_child_ids_json FROM outing_plans WHERE user_id = ?",
        (user_id,),
    ).fetchall():
        try:
            parsed = json.loads(str(row[1] or "[]"))
        except ValueError:
            continue
        if isinstance(parsed, list) and child_id in parsed:
            remaining = [cid for cid in parsed if cid != child_id]
            conn.execute(
                "UPDATE outing_plans SET participant_child_ids_json = ? WHERE user_id = ? AND id = ?",
                (json.dumps(remaining, ensure_ascii=False), user_id, str(row[0])),
            )


class WeekendOutingStore:
    """SQLite repository for household places, packing templates, and outing plans."""

    def __init__(self, db_path: Path) -> None:
        self._db_path = db_path
        ensure_schema_initialized(self._db_path)
        with self._connect() as conn:
            apply_outing_schema(conn)

    def _connect(self) -> AbstractContextManager[sqlite3.Connection]:
        return open_sqlite_connection(self._db_path)

    # --- Places ---
    def list_places(
        self,
        user_id: str,
        *,
        setting_type: str = "",
        rain_friendly: bool | None = None,
        max_drive: int | None = None,
        stroller_friendly: bool | None = None,
        q: str = "",
    ) -> list[OutingPlace]:
        with self._connect() as conn:
            return list_places_in_conn(
                conn, user_id, setting_type=setting_type, rain_friendly=rain_friendly,
                max_drive=max_drive, stroller_friendly=stroller_friendly, q=q,
            )

    def get_place(self, user_id: str, place_id: str) -> OutingPlace:
        with self._connect() as conn:
            found = resolve_place_in_conn(conn, user_id, place_id)
            if found is None:
                raise KeyError("未找到该宝藏去处")
            return found

    def create_place(self, user_id: str, req: CreateOutingPlaceReq) -> OutingPlace:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            return create_place_in_conn(conn, user_id, req)

    def update_place(self, user_id: str, place_id: str, req: UpdateOutingPlaceReq) -> OutingPlace:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            return update_place_in_conn(conn, user_id, place_id, req)

    def delete_place(self, user_id: str, place_id: str) -> bool:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            conn.execute(
                "UPDATE outing_plans SET place_id = NULL WHERE user_id = ? AND place_id = ?",
                (user_id, place_id),
            )
            cur = conn.execute(
                "DELETE FROM outing_places WHERE user_id = ? AND id = ?", (user_id, place_id)
            )
            return cur.rowcount > 0

    # --- Packing Templates ---
    def list_packing_templates(self, user_id: str) -> list[OutingPackingTemplate]:
        with self._connect() as conn:
            has_any = conn.execute(
                "SELECT 1 FROM outing_packing_templates WHERE user_id = ? LIMIT 1", (user_id,)
            ).fetchone() is not None
            if not has_any:
                conn.execute("BEGIN IMMEDIATE")
                ensure_default_packing_templates(conn, user_id)
            rows = conn.execute(
                """SELECT * FROM outing_packing_templates WHERE user_id = ?
                   ORDER BY is_builtin DESC, created_at ASC""",
                (user_id,),
            ).fetchall()
            return [row_to_template(r) for r in rows]

    def get_packing_template(
        self, user_id: str, *, template_id: str | None = None, category: OutingCategory | None = None
    ) -> OutingPackingTemplate | None:
        templates = self.list_packing_templates(user_id)
        if template_id and template_id.strip():
            for tpl in templates:
                if tpl.id == template_id.strip():
                    return tpl
            raise KeyError("未找到该打包模板")
        if category:
            for tpl in templates:
                if tpl.category == category:
                    return tpl
        return None

    def create_packing_template(
        self, user_id: str, req: CreatePackingTemplateReq
    ) -> OutingPackingTemplate:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            return create_template_in_conn(conn, user_id, req)

    def update_packing_template(
        self, user_id: str, template_id: str, req: UpdatePackingTemplateReq
    ) -> OutingPackingTemplate:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            return update_template_in_conn(conn, user_id, template_id, req)

    def delete_packing_template(self, user_id: str, template_id: str) -> bool:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            cur = conn.execute(
                "DELETE FROM outing_packing_templates WHERE user_id = ? AND id = ?",
                (user_id, template_id),
            )
            return cur.rowcount > 0

    # --- Plans ---
    def list_plans(self, user_id: str, *, status: OutingStatus | None = None) -> list[OutingPlan]:
        with self._connect() as conn:
            if status in ("planned", "completed"):
                rows = conn.execute(
                    """SELECT * FROM outing_plans WHERE user_id = ? AND status = ?
                       ORDER BY planned_date DESC, created_at DESC""",
                    (user_id, status),
                ).fetchall()
            else:
                rows = conn.execute(
                    """SELECT * FROM outing_plans WHERE user_id = ?
                       ORDER BY planned_date DESC, created_at DESC""",
                    (user_id,),
                ).fetchall()
            return [row_to_plan(r) for r in rows]

    def get_plan(self, user_id: str, plan_id: str) -> OutingPlan:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM outing_plans WHERE user_id = ? AND id = ?", (user_id, plan_id)
            ).fetchone()
            if row is None:
                raise KeyError("未找到该出游计划")
            return row_to_plan(row)

    def create_plan(
        self, user_id: str, req: CreateOutingPlanReq, *, generated_by: GeneratedBy = "manual"
    ) -> OutingPlan:
        plan_id = f"pln_{uuid.uuid4().hex[:10]}"
        now_iso = app_now().isoformat(timespec="seconds")
        planned_date = validate_iso_date(req.planned_date, app_today())
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            place = resolve_place_in_conn(conn, user_id, req.place_id)
            participants = validate_household_children_in_conn(conn, user_id, req.participant_child_ids)
            packing = list(req.packing_items)
            if not packing and req.template_id:
                tpl_row = conn.execute(
                    "SELECT * FROM outing_packing_templates WHERE user_id = ? AND id = ?",
                    (user_id, req.template_id.strip()),
                ).fetchone()
                if tpl_row is None:
                    raise KeyError("未找到该打包模板")
                tpl = row_to_template(tpl_row)
                packing = [
                    PackingItem(id=f"pk_{uuid.uuid4().hex[:8]}", label_zh=it.label_zh, essential=it.essential)
                    for it in tpl.items
                ]
            row = conn.execute(
                """INSERT INTO outing_plans
                   (id, user_id, title_zh, planned_date, place_id, place_name_zh, category,
                    participant_child_ids_json, sunny_plan_json, rainy_plan_json, bingo_items_json,
                    packing_items_json, status, generated_by, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'planned', ?, ?, ?) RETURNING *""",
                (
                    plan_id, user_id, req.title_zh.strip(), planned_date,
                    place.id if place else None,
                    req.place_name_zh.strip() or (place.name_zh if place else ""),
                    req.category, json.dumps(participants, ensure_ascii=False),
                    json.dumps(req.sunny_plan.model_dump(), ensure_ascii=False),
                    json.dumps(req.rainy_plan.model_dump(), ensure_ascii=False),
                    json.dumps([b.model_dump() for b in req.bingo_items], ensure_ascii=False),
                    json.dumps([p.model_dump() for p in packing], ensure_ascii=False),
                    generated_by, now_iso, now_iso,
                ),
            ).fetchone()
            return row_to_plan(row)

    def update_plan(self, user_id: str, plan_id: str, req: UpdateOutingPlanReq) -> OutingPlan:
        fields = req.model_fields_set
        now_iso = app_now().isoformat(timespec="seconds")
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute(
                "SELECT * FROM outing_plans WHERE user_id = ? AND id = ?", (user_id, plan_id)
            ).fetchone()
            if row is None:
                raise KeyError("未找到该出游计划")
            existing = row_to_plan(row)
            place_id, place_name = existing.place_id, existing.place_name_zh
            if "place_id" in fields:
                place = resolve_place_in_conn(conn, user_id, req.place_id)
                place_id = place.id if place else None
                if place and "place_name_zh" not in fields:
                    place_name = place.name_zh
            if "place_name_zh" in fields and req.place_name_zh is not None:
                place_name = req.place_name_zh.strip()
            participants = (
                validate_household_children_in_conn(conn, user_id, req.participant_child_ids or [])
                if "participant_child_ids" in fields else existing.participant_child_ids
            )
            planned_date = (
                validate_iso_date(req.planned_date, app_today())
                if "planned_date" in fields else existing.planned_date
            )
            sunny = req.sunny_plan if ("sunny_plan" in fields and req.sunny_plan is not None) else existing.sunny_plan
            rainy = req.rainy_plan if ("rainy_plan" in fields and req.rainy_plan is not None) else existing.rainy_plan
            bingo = req.bingo_items if ("bingo_items" in fields and req.bingo_items is not None) else existing.bingo_items
            packing = req.packing_items if ("packing_items" in fields and req.packing_items is not None) else existing.packing_items
            updated = conn.execute(
                """UPDATE outing_plans
                   SET title_zh = ?, planned_date = ?, place_id = ?, place_name_zh = ?, category = ?,
                       participant_child_ids_json = ?, sunny_plan_json = ?, rainy_plan_json = ?,
                       bingo_items_json = ?, packing_items_json = ?, updated_at = ?
                   WHERE user_id = ? AND id = ? RETURNING *""",
                (
                    req.title_zh.strip() if ("title_zh" in fields and req.title_zh is not None) else existing.title_zh,
                    planned_date, place_id, place_name,
                    req.category if ("category" in fields and req.category is not None) else existing.category,
                    json.dumps(participants, ensure_ascii=False),
                    json.dumps(sunny.model_dump(), ensure_ascii=False),
                    json.dumps(rainy.model_dump(), ensure_ascii=False),
                    json.dumps([b.model_dump() for b in bingo], ensure_ascii=False),
                    json.dumps([p.model_dump() for p in packing], ensure_ascii=False),
                    now_iso, user_id, plan_id,
                ),
            ).fetchone()
            return row_to_plan(updated)

    def delete_plan_with_media(self, user_id: str, plan_id: str) -> tuple[bool, list[str]]:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute(
                "DELETE FROM outing_plans WHERE user_id = ? AND id = ? RETURNING review_photos_json",
                (user_id, plan_id),
            ).fetchone()
            if row is None:
                return False, []
            return True, collect_unreferenced_media_ids_in_conn(
                conn, user_id, parse_json(row["review_photos_json"], [])
            )

    def complete_plan(
        self, user_id: str, plan_id: str, req: CompleteOutingPlanReq,
        *, stars_store: StarsRepository | None = None,
    ) -> OutingPlanCompleteResult:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute(
                "SELECT * FROM outing_plans WHERE user_id = ? AND id = ?", (user_id, plan_id)
            ).fetchone()
            if row is None:
                raise KeyError("未找到该出游计划")
            existing = row_to_plan(row)
            already, stars, milestones, checkins, seed = execute_complete_outing_in_conn(
                conn, user_id=user_id, plan_id=plan_id, plan_row=row,
                existing_plan=existing, req=req, stars_store=stars_store,
            )
            latest_row = conn.execute(
                "SELECT * FROM outing_plans WHERE user_id = ? AND id = ?", (user_id, plan_id)
            ).fetchone()
            return OutingPlanCompleteResult(
                plan=row_to_plan(latest_row), already_completed=already,
                stars_awarded_by_child=stars, milestones_created=milestones,
                habit_checkins_created=checkins, bedtime_memory_seed_zh=seed,
            )

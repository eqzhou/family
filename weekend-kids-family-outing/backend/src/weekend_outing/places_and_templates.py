"""Row mappers and SQLite transaction helpers for outing places and packing templates."""

from __future__ import annotations

import json
import sqlite3
import uuid

from qinzi_hub.time_utils import app_now

from weekend_outing.domain import (
    BingoTaskItem,
    CreateOutingPlaceReq,
    CreatePackingTemplateReq,
    OutingPackingTemplate,
    OutingPlace,
    OutingPlan,
    PackingItem,
    PackingTemplateItem,
    UpdateOutingPlaceReq,
    UpdatePackingTemplateReq,
    WeatherPlanOption,
    dedupe_ids,
)
from weekend_outing.schema import ensure_default_packing_templates


def parse_json[T](raw: object, default: T) -> T:
    try:
        loaded = json.loads(str(raw or ""))
    except (TypeError, ValueError):
        return default
    return loaded if isinstance(loaded, type(default)) else default


def row_to_place(row: sqlite3.Row) -> OutingPlace:
    return OutingPlace(
        id=str(row["id"]),
        name_zh=str(row["name_zh"]),
        setting_type=row["setting_type"],
        rain_friendly=bool(row["rain_friendly"]),
        drive_minutes=int(row["drive_minutes"]),
        stroller_friendly=bool(row["stroller_friendly"]),
        nursing_room=bool(row["nursing_room"]),
        min_age=float(row["min_age"]),
        max_age=float(row["max_age"]),
        reservation_tip_zh=str(row["reservation_tip_zh"] or ""),
        visited_count=int(row["visited_count"] or 0),
        pitfall_notes_zh=str(row["pitfall_notes_zh"] or ""),
        tags=parse_json(row["tags_json"], []),
        created_at=str(row["created_at"]),
        updated_at=str(row["updated_at"]),
    )


def row_to_template(row: sqlite3.Row) -> OutingPackingTemplate:
    raw_items = parse_json(row["items_json"], [])
    return OutingPackingTemplate(
        id=str(row["id"]),
        category=row["category"],
        title_zh=str(row["title_zh"]),
        items=[PackingTemplateItem.model_validate(it) for it in raw_items if isinstance(it, dict)],
        is_builtin=bool(row["is_builtin"]),
        created_at=str(row["created_at"]),
        updated_at=str(row["updated_at"]),
    )


def row_to_plan(row: sqlite3.Row) -> OutingPlan:
    raw_sunny = parse_json(row["sunny_plan_json"], {})
    raw_rainy = parse_json(row["rainy_plan_json"], {})
    raw_bingo = parse_json(row["bingo_items_json"], [])
    raw_packing = parse_json(row["packing_items_json"], [])
    return OutingPlan(
        id=str(row["id"]),
        title_zh=str(row["title_zh"]),
        planned_date=str(row["planned_date"]),
        place_id=str(row["place_id"]) if row["place_id"] else None,
        place_name_zh=str(row["place_name_zh"] or ""),
        category=row["category"],
        participant_child_ids=parse_json(row["participant_child_ids_json"], []),
        sunny_plan=WeatherPlanOption.model_validate(raw_sunny) if raw_sunny else WeatherPlanOption(),
        rainy_plan=WeatherPlanOption.model_validate(raw_rainy) if raw_rainy else WeatherPlanOption(),
        bingo_items=[BingoTaskItem.model_validate(b) for b in raw_bingo if isinstance(b, dict)],
        packing_items=[PackingItem.model_validate(p) for p in raw_packing if isinstance(p, dict)],
        status=row["status"],
        generated_by=row["generated_by"],
        review_rating=int(row["review_rating"]) if row["review_rating"] is not None else None,
        review_notes_zh=str(row["review_notes_zh"] or ""),
        review_quote_zh=str(row["review_quote_zh"] or ""),
        review_photos=parse_json(row["review_photos_json"], []),
        bedtime_memory_seed_zh=str(row["bedtime_memory_seed_zh"] or ""),
        completed_at=str(row["completed_at"]) if row["completed_at"] else None,
        created_at=str(row["created_at"]),
        updated_at=str(row["updated_at"]),
    )


def resolve_place_in_conn(
    conn: sqlite3.Connection, user_id: str, place_id: str | None
) -> OutingPlace | None:
    clean = (place_id or "").strip()
    if not clean:
        return None
    row = conn.execute(
        "SELECT * FROM outing_places WHERE user_id = ? AND id = ?", (user_id, clean)
    ).fetchone()
    if row is None:
        raise KeyError("未找到该宝藏去处")
    return row_to_place(row)


def list_places_in_conn(
    conn: sqlite3.Connection,
    user_id: str,
    *,
    setting_type: str = "",
    rain_friendly: bool | None = None,
    max_drive: int | None = None,
    stroller_friendly: bool | None = None,
    q: str = "",
) -> list[OutingPlace]:
    clauses = ["user_id = ?"]
    params: list[object] = [user_id]
    if setting_type in ("indoor", "outdoor", "mixed"):
        clauses.append("setting_type = ?")
        params.append(setting_type)
    if rain_friendly is not None:
        clauses.append("rain_friendly = ?")
        params.append(1 if rain_friendly else 0)
    if max_drive is not None:
        clauses.append("drive_minutes <= ?")
        params.append(max(0, max_drive))
    if stroller_friendly is not None:
        clauses.append("stroller_friendly = ?")
        params.append(1 if stroller_friendly else 0)
    if q.strip():
        clauses.append("(name_zh LIKE ? OR pitfall_notes_zh LIKE ? OR tags_json LIKE ?)")
        like = f"%{q.strip()}%"
        params.extend([like, like, like])
    rows = conn.execute(
        f"SELECT * FROM outing_places WHERE {' AND '.join(clauses)} ORDER BY visited_count DESC, updated_at DESC",
        params,
    ).fetchall()
    return [row_to_place(r) for r in rows]


def create_place_in_conn(
    conn: sqlite3.Connection, user_id: str, req: CreateOutingPlaceReq
) -> OutingPlace:
    place_id = f"plc_{uuid.uuid4().hex[:10]}"
    now_iso = app_now().isoformat(timespec="seconds")
    tags = dedupe_ids(req.tags)[:10]
    row = conn.execute(
        """INSERT INTO outing_places
           (id, user_id, name_zh, setting_type, rain_friendly, drive_minutes, stroller_friendly,
            nursing_room, min_age, max_age, reservation_tip_zh, visited_count, pitfall_notes_zh,
            tags_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?) RETURNING *""",
        (
            place_id, user_id, req.name_zh.strip(), req.setting_type,
            1 if req.rain_friendly else 0, req.drive_minutes, 1 if req.stroller_friendly else 0,
            1 if req.nursing_room else 0, req.min_age, req.max_age,
            req.reservation_tip_zh.strip(), req.pitfall_notes_zh.strip(),
            json.dumps(tags, ensure_ascii=False), now_iso, now_iso,
        ),
    ).fetchone()
    return row_to_place(row)


def update_place_in_conn(
    conn: sqlite3.Connection, user_id: str, place_id: str, req: UpdateOutingPlaceReq
) -> OutingPlace:
    fields = req.model_fields_set
    now_iso = app_now().isoformat(timespec="seconds")
    existing = resolve_place_in_conn(conn, user_id, place_id)
    if existing is None:
        raise KeyError("未找到该宝藏去处")
    min_age = req.min_age if ("min_age" in fields and req.min_age is not None) else existing.min_age
    max_age = req.max_age if ("max_age" in fields and req.max_age is not None) else existing.max_age
    if max_age < min_age:
        raise ValueError("最大适龄不能小于最小适龄")
    tags = dedupe_ids(req.tags)[:10] if ("tags" in fields and req.tags is not None) else existing.tags
    rain = req.rain_friendly if ("rain_friendly" in fields and req.rain_friendly is not None) else existing.rain_friendly
    stroller = req.stroller_friendly if ("stroller_friendly" in fields and req.stroller_friendly is not None) else existing.stroller_friendly
    nursing = req.nursing_room if ("nursing_room" in fields and req.nursing_room is not None) else existing.nursing_room
    row = conn.execute(
        """UPDATE outing_places
           SET name_zh = ?, setting_type = ?, rain_friendly = ?, drive_minutes = ?,
               stroller_friendly = ?, nursing_room = ?, min_age = ?, max_age = ?,
               reservation_tip_zh = ?, pitfall_notes_zh = ?, tags_json = ?, updated_at = ?
           WHERE user_id = ? AND id = ? RETURNING *""",
        (
            req.name_zh.strip() if ("name_zh" in fields and req.name_zh is not None) else existing.name_zh,
            req.setting_type if ("setting_type" in fields and req.setting_type is not None) else existing.setting_type,
            1 if rain else 0,
            req.drive_minutes if ("drive_minutes" in fields and req.drive_minutes is not None) else existing.drive_minutes,
            1 if stroller else 0,
            1 if nursing else 0,
            min_age, max_age,
            (req.reservation_tip_zh or "").strip() if "reservation_tip_zh" in fields else existing.reservation_tip_zh,
            (req.pitfall_notes_zh or "").strip() if "pitfall_notes_zh" in fields else existing.pitfall_notes_zh,
            json.dumps(tags, ensure_ascii=False), now_iso, user_id, place_id,
        ),
    ).fetchone()
    return row_to_place(row)


def create_template_in_conn(
    conn: sqlite3.Connection, user_id: str, req: CreatePackingTemplateReq
) -> OutingPackingTemplate:
    tpl_id = f"ptpl_{uuid.uuid4().hex[:10]}"
    now_iso = app_now().isoformat(timespec="seconds")
    ensure_default_packing_templates(conn, user_id)
    row = conn.execute(
        """INSERT INTO outing_packing_templates
           (id, user_id, category, title_zh, items_json, is_builtin, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 0, ?, ?) RETURNING *""",
        (
            tpl_id, user_id, req.category, req.title_zh.strip(),
            json.dumps([it.model_dump() for it in req.items], ensure_ascii=False),
            now_iso, now_iso,
        ),
    ).fetchone()
    return row_to_template(row)


def update_template_in_conn(
    conn: sqlite3.Connection, user_id: str, template_id: str, req: UpdatePackingTemplateReq
) -> OutingPackingTemplate:
    fields = req.model_fields_set
    now_iso = app_now().isoformat(timespec="seconds")
    row = conn.execute(
        "SELECT * FROM outing_packing_templates WHERE user_id = ? AND id = ?",
        (user_id, template_id),
    ).fetchone()
    if row is None:
        raise KeyError("未找到该打包模板")
    existing = row_to_template(row)
    items = req.items if ("items" in fields and req.items is not None) else existing.items
    updated = conn.execute(
        """UPDATE outing_packing_templates
           SET category = ?, title_zh = ?, items_json = ?, updated_at = ?
           WHERE user_id = ? AND id = ? RETURNING *""",
        (
            req.category if ("category" in fields and req.category is not None) else existing.category,
            req.title_zh.strip() if ("title_zh" in fields and req.title_zh is not None) else existing.title_zh,
            json.dumps([it.model_dump() for it in items], ensure_ascii=False),
            now_iso, user_id, template_id,
        ),
    ).fetchone()
    return row_to_template(updated)

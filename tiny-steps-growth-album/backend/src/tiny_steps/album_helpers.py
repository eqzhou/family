"""Pure age formatting, personal body-growth trend, grouping, and filtering helpers."""

from __future__ import annotations

import json
import sqlite3
from collections import Counter
from datetime import date

from tiny_steps.domain import (
    NO_REFERENCE_BAND_NOTE_ZH,
    BodyGrowthPoint,
    BodyGrowthSnapshot,
    GrowthMilestone,
    GrowthMonthGroup,
    HighlightFamilyCheckin,
    TimelineEntry,
)


def parse_media_urls_json(raw: object) -> list[str]:
    """Safely decode a persisted JSON list of private media URLs."""
    if not isinstance(raw, str) or not raw.strip():
        return []
    try:
        data = json.loads(raw)
    except (ValueError, TypeError):
        return []
    if not isinstance(data, list):
        return []
    return [str(item).strip() for item in data if isinstance(item, str) and str(item).strip()]


def format_age_at_date(birth_date_iso: str, target_date_iso: str) -> str:
    """Compute exact child age label (e.g. '4 岁 5 个月') at a calendar date."""
    if not birth_date_iso.strip() or not target_date_iso.strip():
        return ""
    try:
        birth = date.fromisoformat(birth_date_iso.strip()[:10])
        target = date.fromisoformat(target_date_iso.strip()[:10])
    except ValueError:
        return ""
    if target < birth:
        return ""
    months = (target.year - birth.year) * 12 + (target.month - birth.month)
    if target.day < birth.day:
        months -= 1
    if months < 0:
        return ""
    years, rem_months = divmod(months, 12)
    if years == 0:
        return f"{rem_months} 个月" if rem_months > 0 else "出生当月"
    if rem_months == 0:
        return f"{years} 岁"
    return f"{years} 岁 {rem_months} 个月"


def build_body_growth_snapshot(
    milestones: list[GrowthMilestone], birth_date: str = ""
) -> BodyGrowthSnapshot:
    """Build chronological personal height/weight points with MoM deltas (zero fabricated bands)."""
    with_body = [m for m in milestones if m.height_cm is not None or m.weight_kg is not None]
    with_body.sort(key=lambda m: (m.happened_date, m.created_at))

    points: list[BodyGrowthPoint] = []
    prev_h: float | None = None
    prev_w: float | None = None
    for m in with_body:
        h_delta = round(m.height_cm - prev_h, 1) if (m.height_cm is not None and prev_h is not None) else None
        w_delta = round(m.weight_kg - prev_w, 1) if (m.weight_kg is not None and prev_w is not None) else None
        if m.height_cm is not None:
            prev_h = m.height_cm
        if m.weight_kg is not None:
            prev_w = m.weight_kg
        points.append(
            BodyGrowthPoint(
                milestone_id=m.id,
                recorded_date=m.happened_date,
                age_label_zh=format_age_at_date(birth_date, m.happened_date),
                height_cm=m.height_cm,
                weight_kg=m.weight_kg,
                height_delta_cm=h_delta,
                weight_delta_kg=w_delta,
            )
        )

    latest_h: float | None = None
    latest_w: float | None = None
    rec_date: str | None = None
    for pt in reversed(points):
        if latest_h is None and pt.height_cm is not None:
            latest_h = pt.height_cm
            rec_date = rec_date or pt.recorded_date
        if latest_w is None and pt.weight_kg is not None:
            latest_w = pt.weight_kg
            rec_date = rec_date or pt.recorded_date
        if latest_h is not None and latest_w is not None:
            break

    return BodyGrowthSnapshot(
        latest_height_cm=latest_h,
        latest_weight_kg=latest_w,
        recorded_date=rec_date,
        has_reference_bands=False,
        reference_band_note_zh=NO_REFERENCE_BAND_NOTE_ZH,
        history=points,
    )


def build_month_groups(entries: list[TimelineEntry]) -> list[GrowthMonthGroup]:
    """Count entries per YYYY-MM bucket in reverse chronological order."""
    counts: Counter[str] = Counter()
    for entry in entries:
        month_key = entry.occurred_date[:7]
        if len(month_key) == 7:
            counts[month_key] += 1
    groups: list[GrowthMonthGroup] = []
    for month_key in sorted(counts.keys(), reverse=True):
        year, month = month_key.split("-")
        groups.append(
            GrowthMonthGroup(
                month_key=month_key,
                label_zh=f"{int(year)} 年 {int(month)} 月",
                entry_count=counts[month_key],
            )
        )
    return groups


def filter_timeline_entries(
    entries: list[TimelineEntry],
    *,
    kind: str = "",
    month: str = "",
    query: str = "",
) -> list[TimelineEntry]:
    """Filter timeline entries by UI category, YYYY-MM month, and keyword query."""
    clean_kind = kind.strip().lower()
    clean_month = month.strip()
    clean_q = query.strip().lower()
    result: list[TimelineEntry] = []
    for entry in entries:
        if clean_kind and clean_kind != "all":
            if clean_kind == "achievement":
                if entry.kind not in ("skill_badge", "wish_redeemed"):
                    continue
            elif entry.kind != clean_kind:
                continue
        if clean_month and not entry.occurred_date.startswith(clean_month):
            continue
        if clean_q:
            haystack = " ".join(
                (entry.title_zh, entry.subtitle_zh, entry.badge_zh, entry.location_zh)
            ).lower()
            if clean_q not in haystack:
                continue
        result.append(entry)
    return result


def list_highlight_family_checkins_in_conn(
    conn: sqlite3.Connection,
    user_id: str,
    child_id: str,
    *,
    limit: int = 100,
) -> list[HighlightFamilyCheckin]:
    """Read-only projection of Family Moments check-ins with photos or non-empty warm notes."""
    rows = conn.execute(
        """
        SELECT c.id, c.checkin_date, c.note_zh, c.companion_role, c.photo_url,
               c.mood_tag, c.created_at, h.title_zh AS habit_title_zh, h.icon_key
        FROM family_habit_checkins c
        LEFT JOIN family_habits h ON h.id = c.habit_id AND h.user_id = c.user_id
        WHERE c.user_id = ? AND c.child_id = ?
          AND (TRIM(COALESCE(c.photo_url, '')) != '' OR TRIM(COALESCE(c.note_zh, '')) != '')
        ORDER BY c.checkin_date DESC, c.created_at DESC
        LIMIT ?
        """,
        (user_id, child_id, max(1, min(limit, 200))),
    ).fetchall()
    items: list[HighlightFamilyCheckin] = []
    for r in rows:
        items.append(
            HighlightFamilyCheckin(
                id=str(r["id"]),
                habit_title_zh=str(r["habit_title_zh"] or "家庭时光打卡"),
                icon_key=str(r["icon_key"] or "star"),
                checkin_date=str(r["checkin_date"]),
                note_zh=str(r["note_zh"] or ""),
                companion_role=str(r["companion_role"] or "family"),
                photo_url=str(r["photo_url"] or ""),
                mood_tag=str(r["mood_tag"] or ""),
                created_at=str(r["created_at"] or ""),
            )
        )
    return items

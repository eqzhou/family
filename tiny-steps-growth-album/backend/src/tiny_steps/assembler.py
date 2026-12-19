"""Pure timeline aggregation and filtering for Tiny Steps (小脚印)."""

from __future__ import annotations

from collections.abc import Sequence

from qinzi_hub.domain.models import (
    ChildProfile,
    EarnedSticker,
    IllustratedStorybook,
    MasteryRecord,
)
from qinzi_hub.domain.spaced_repetition import parse_practiced_date
from qinzi_hub.domain.stars import StarEvent
from qinzi_hub.time_utils import app_today

from tiny_steps.album_helpers import (
    build_body_growth_snapshot,
    build_month_groups,
    filter_timeline_entries,
    format_age_at_date,
)
from tiny_steps.domain import (
    MILESTONE_CATEGORY_LABELS,
    GrowthAlbumResponse,
    GrowthMilestone,
    HighlightFamilyCheckin,
    TimelineEntry,
)
from tiny_steps.skill_labels import resolve_friendly_skill_label

_COMPANION_ROLE_ZH: dict[str, str] = {
    "mom": "妈妈陪伴",
    "dad": "爸爸陪伴",
    "grandparents": "祖辈陪伴",
    "family": "全家陪伴",
}


def assemble_growth_album(
    *,
    child: ChildProfile,
    milestones: list[GrowthMilestone],
    stickers: list[EarnedSticker],
    books: list[IllustratedStorybook],
    mastery: list[MasteryRecord],
    star_events: list[StarEvent],
    family_checkins: Sequence[HighlightFamilyCheckin] = (),
    query: str = "",
    month: str = "",
    kind: str = "all",
    offset: int = 0,
    limit: int = 100,
) -> GrowthAlbumResponse:
    """Merge multi-studio achievements, family highlights, and milestones into one timeline."""
    entries: list[TimelineEntry] = []
    birth_date = getattr(child, "birth_date", "") or ""
    today_iso = app_today().isoformat()

    for m in milestones:
        body_bits = []
        if m.height_cm is not None:
            body_bits.append(f"身高 {m.height_cm} cm")
        if m.weight_kg is not None:
            body_bits.append(f"体重 {m.weight_kg} kg")
        if m.location_zh:
            body_bits.append(f"📍 {m.location_zh}")
        sub = " · ".join([*body_bits, *([m.note_zh] if m.note_zh else [])])
        time_part = m.created_at[11:19] if len(m.created_at) >= 19 else "23:59:59"
        entries.append(
            TimelineEntry(
                id=f"milestone:{m.id}",
                kind="milestone",
                occurred_date=m.happened_date,
                sort_ts=f"{m.happened_date}T{time_part}",
                title_zh=m.title_zh,
                subtitle_zh=sub,
                badge_zh=MILESTONE_CATEGORY_LABELS.get(m.category, "成长脚印"),
                icon_key=m.icon_key,
                image_url=m.media_urls[0] if m.media_urls else None,
                media_urls=list(m.media_urls),
                audio_url=m.audio_url or None,
                location_zh=m.location_zh,
                child_age_label_zh=format_age_at_date(birth_date, m.happened_date),
                spoken_text=f"{m.title_zh}。{m.note_zh}" if m.note_zh else m.title_zh,
                spoken_lang="zh-CN",
                milestone_id=m.id,
                height_cm=m.height_cm,
                weight_kg=m.weight_kg,
            )
        )

    for st in stickers:
        parsed_st = parse_practiced_date(st.created_at)
        date_part = parsed_st.isoformat() if parsed_st is not None else (st.created_at[:10] if len(st.created_at) >= 10 else today_iso)
        entries.append(
            TimelineEntry(
                id=f"artwork:{st.id}",
                kind="artwork",
                occurred_date=date_part,
                sort_ts=st.created_at,
                title_zh=f"水彩作品：{st.english_phrase}",
                subtitle_zh="神笔涂色板原创水彩画" + ("（含手绘原稿对比）" if st.sketch_url else ""),
                badge_zh="神笔画作",
                icon_key=st.icon_key or "studio_palette",
                image_url=st.image_url or st.sketch_url,
                sketch_url=st.sketch_url,
                audio_url=st.audio_url,
                child_age_label_zh=format_age_at_date(birth_date, date_part),
                spoken_text=st.english_phrase,
                spoken_lang="en-US",
            )
        )

    for bk in books:
        parsed_bk = parse_practiced_date(bk.created_at)
        date_part = parsed_bk.isoformat() if parsed_bk is not None else (bk.created_at[:10] if len(bk.created_at) >= 10 else today_iso)
        cover_url = next((p.image_url for p in bk.pages if p.image_url), None)
        is_bedtime = bk.theme.startswith("bedtime:")
        entries.append(
            TimelineEntry(
                id=f"book:{bk.id}",
                kind="storybook",
                occurred_date=date_part,
                sort_ts=bk.created_at,
                title_zh=f"《{bk.title_zh}》",
                subtitle_zh=f"{bk.title_en} · 共 {len(bk.pages)} 页",
                badge_zh="晚安故事" if is_bedtime else "原创绘本",
                icon_key="star" if is_bedtime else "studio_storybook",
                image_url=cover_url,
                child_age_label_zh=format_age_at_date(birth_date, date_part),
                spoken_text=bk.pages[0].english_text if bk.pages else bk.title_en,
                spoken_lang="en-US",
                book_id=bk.id,
                is_bedtime=is_bedtime,
            )
        )

    displayed_skill_count = 0
    mastered_skills = [r for r in mastery if r.level >= 2 and r.last_practiced]
    for rec in mastered_skills:
        parsed_rec = parse_practiced_date(rec.last_practiced or "")
        date_part = parsed_rec.isoformat() if parsed_rec is not None else (rec.last_practiced or "")[:10]
        title = resolve_friendly_skill_label(rec.skill_id)
        if title is None:
            continue
        displayed_skill_count += 1
        entries.append(
            TimelineEntry(
                id=f"skill:{rec.domain}:{rec.skill_id}",
                kind="skill_badge",
                occurred_date=date_part,
                sort_ts=rec.last_practiced or date_part,
                title_zh=f"点亮「{title}」{rec.level} 星勋章",
                subtitle_zh=f"累计练习 {rec.total_attempts} 次，掌握扎实",
                badge_zh="技能点亮",
                icon_key="trophy_crown",
                child_age_label_zh=format_age_at_date(birth_date, date_part),
                spoken_text=f"恭喜{child.display_name}点亮了{title}技能勋章！",
                spoken_lang="zh-CN",
            )
        )

    for ev in star_events:
        if ev.source == "wish_redeem" or ev.delta < 0:
            entries.append(
                TimelineEntry(
                    id=f"wish:{ev.id}",
                    kind="wish_redeemed",
                    occurred_date=ev.event_date,
                    sort_ts=ev.created_at,
                    title_zh=ev.reason_zh,
                    subtitle_zh=f"用 {abs(ev.delta)} 颗努力小星星圆满兑现",
                    badge_zh="心愿达成",
                    icon_key="star",
                    child_age_label_zh=format_age_at_date(birth_date, ev.event_date),
                    spoken_text=ev.reason_zh,
                    spoken_lang="zh-CN",
                )
            )

    synced_milestone_ids = {m.id for m in milestones if m.id.startswith("mls-fm-")}
    family_moment_count = 0
    for chk in family_checkins:
        if f"mls-fm-{chk.id}" in synced_milestone_ids:
            continue
        family_moment_count += 1
        role_label = _COMPANION_ROLE_ZH.get(chk.companion_role, "全家陪伴")
        sub = " · ".join(bit for bit in (role_label, chk.note_zh) if bit)
        time_part = chk.created_at[11:19] if len(chk.created_at) >= 19 else "12:00:00"
        entries.append(
            TimelineEntry(
                id=f"family:{chk.id}",
                kind="family_moment",
                occurred_date=chk.checkin_date,
                sort_ts=f"{chk.checkin_date}T{time_part}",
                title_zh=f"家庭时光：{chk.habit_title_zh}",
                subtitle_zh=sub,
                badge_zh="家庭高光",
                icon_key=chk.icon_key or "star",
                image_url=chk.photo_url or None,
                media_urls=[chk.photo_url] if chk.photo_url else [],
                child_age_label_zh=format_age_at_date(birth_date, chk.checkin_date),
                companion_role=chk.companion_role,
                mood_tag=chk.mood_tag,
                spoken_text=f"{chk.habit_title_zh}。{chk.note_zh}" if chk.note_zh else chk.habit_title_zh,
                spoken_lang="zh-CN",
            )
        )

    entries.sort(key=lambda item: (item.occurred_date, item.sort_ts), reverse=True)
    months = build_month_groups(entries)
    filtered = filter_timeline_entries(entries, kind=kind, month=month, query=query)
    safe_offset = max(0, offset)
    safe_limit = max(1, min(limit, 200))
    page = filtered[safe_offset : safe_offset + safe_limit]

    return GrowthAlbumResponse(
        child_id=child.id,
        child_name=child.display_name,
        birth_date=birth_date,
        total_entries=len(entries),
        total_filtered_entries=len(filtered),
        milestone_count=len(milestones),
        artwork_count=len(stickers),
        storybook_count=len(books),
        mastered_skill_count=displayed_skill_count,
        family_moment_count=family_moment_count,
        offset=safe_offset,
        limit=safe_limit,
        has_more=safe_offset + len(page) < len(filtered),
        months=months,
        body_growth=build_body_growth_snapshot(milestones, birth_date),
        entries=page,
    )

"""SQLite store and pure timeline aggregation for Tiny Steps (小脚印)."""

from __future__ import annotations

import sqlite3
import uuid
from contextlib import AbstractContextManager
from pathlib import Path

from qinzi_hub.domain.models import (
    ChildProfile,
    EarnedSticker,
    IllustratedStorybook,
    MasteryRecord,
)
from qinzi_hub.domain.stars import StarEvent
from qinzi_hub.repository.schema import initialize_database
from qinzi_hub.repository.sqlite_conn import enable_sqlite_wal, open_sqlite_connection
from qinzi_hub.time_utils import app_now, app_today

from tiny_steps.domain import (
    ALLOWED_MILESTONE_ICONS,
    MILESTONE_CATEGORY_LABELS,
    BodyGrowthSnapshot,
    CreateMilestoneReq,
    GrowthAlbumResponse,
    GrowthMilestone,
    TimelineEntry,
    normalize_happened_date,
)

_FRIENDLY_SKILL_ZH: dict[str, str] = {
    "count_1_5": "1–5 点数",
    "subitize_5": "五格一眼识数",
    "flash_subitize": "快闪识数",
    "compare_amount": "比多比少",
    "compare_diff": "比多几个",
    "pattern_ab": "规律小火车",
    "count_6_10": "6–10 十格阵",
    "bonds_5": "5 的分合",
    "bonds_10": "凑 10 好朋友",
    "plate_split": "自由分盘",
    "add_sub_10": "10 以内加减",
    "place_value_20": "11–20 十进位",
    "number_line_hop": "青蛙跳数轴",
    "make_ten_add": "凑十法进位加",
    "break_ten_sub": "破十法退位减",
    "mini_shop_coins": "小商店买东西",
    "balance_logic": "等臂天平推理",
    "word_problem_1step": "生活一步应用题",
    "ordinal_queue": "排队第几个",
    "symmetry_mirror": "魔法对称画",
    "clock_time": "认读小闹钟",
    "hundred_skip": "百数表跳数",
    "buggy_robot_audit": "给迷糊机器人挑错",
    "magic_canvas_prompting": "神笔英文作画",
    "phonemic_rhyme": "英语押韵磨耳朵",
    "phonics_letters": "26 字母自然音",
    "cvc_word_family": "CVC 词族滑块拼读",
    "sight_words_build": "高频词自主造句",
    "roleplay_theater": "森林童话舞台剧",
    "toddler_feed": "喂小恐龙按数取物",
    "toddler_sort": "分类装篮子",
    "toddler_size": "大小排排队",
    "toddler_shape": "图形宝宝找家",
    "toddler_en_listen": "宝宝英语听音找图",
}


class GrowthMilestoneStore:
    """Tenant-isolated SQLite persistence for parent-recorded growth milestones."""

    def __init__(self, db_path: Path) -> None:
        self._db_path = db_path
        self._db_path.parent.mkdir(parents=True, exist_ok=True)
        enable_sqlite_wal(self._db_path)
        with self._connect() as conn:
            initialize_database(conn)

    def _connect(self) -> AbstractContextManager[sqlite3.Connection]:
        return open_sqlite_connection(self._db_path)

    def list_milestones(self, user_id: str, child_id: str, limit: int = 80) -> list[GrowthMilestone]:
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT * FROM growth_milestones
                WHERE user_id = ? AND child_id = ?
                ORDER BY happened_date DESC, created_at DESC
                LIMIT ?
                """,
                (user_id, child_id, max(1, min(limit, 200))),
            ).fetchall()
            return [GrowthMilestone(**dict(r)) for r in rows]

    def create_milestone(
        self, user_id: str, child_id: str, req: CreateMilestoneReq
    ) -> GrowthMilestone:
        happened = normalize_happened_date(req.happened_date, app_today())
        icon = req.icon_key if req.icon_key in ALLOWED_MILESTONE_ICONS else "star"
        now_iso = app_now().isoformat(timespec="seconds")
        milestone = GrowthMilestone(
            id=f"mls-{uuid.uuid4().hex[:10]}",
            child_id=child_id,
            category=req.category,
            title_zh=req.title_zh.strip(),
            note_zh=req.note_zh.strip(),
            happened_date=happened,
            icon_key=icon,
            height_cm=round(req.height_cm, 1) if req.height_cm is not None else None,
            weight_kg=round(req.weight_kg, 1) if req.weight_kg is not None else None,
            created_at=now_iso,
        )
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            conn.execute(
                """
                INSERT INTO growth_milestones
                (id, user_id, child_id, category, title_zh, note_zh, happened_date,
                 icon_key, height_cm, weight_kg, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    milestone.id,
                    user_id,
                    child_id,
                    milestone.category,
                    milestone.title_zh,
                    milestone.note_zh,
                    milestone.happened_date,
                    milestone.icon_key,
                    milestone.height_cm,
                    milestone.weight_kg,
                    milestone.created_at,
                ),
            )
        return milestone

    def delete_milestone(self, user_id: str, child_id: str, milestone_id: str) -> bool:
        with self._connect() as conn:
            conn.execute("BEGIN IMMEDIATE")
            cur = conn.execute(
                "DELETE FROM growth_milestones WHERE user_id = ? AND child_id = ? AND id = ?",
                (user_id, child_id, milestone_id),
            )
            return cur.rowcount > 0


def _compute_body_snapshot(milestones: list[GrowthMilestone]) -> BodyGrowthSnapshot:
    latest_h: float | None = None
    latest_w: float | None = None
    rec_date: str | None = None
    for m in milestones:
        if latest_h is None and m.height_cm is not None:
            latest_h = m.height_cm
            rec_date = rec_date or m.happened_date
        if latest_w is None and m.weight_kg is not None:
            latest_w = m.weight_kg
            rec_date = rec_date or m.happened_date
        if latest_h is not None and latest_w is not None:
            break
    return BodyGrowthSnapshot(
        latest_height_cm=latest_h,
        latest_weight_kg=latest_w,
        recorded_date=rec_date,
    )


def assemble_growth_album(
    *,
    child: ChildProfile,
    milestones: list[GrowthMilestone],
    stickers: list[EarnedSticker],
    books: list[IllustratedStorybook],
    mastery: list[MasteryRecord],
    star_events: list[StarEvent],
) -> GrowthAlbumResponse:
    """Merge multi-studio achievements and family milestones into one chronological scrapbook."""
    entries: list[TimelineEntry] = []

    for m in milestones:
        body_bits = []
        if m.height_cm is not None:
            body_bits.append(f"身高 {m.height_cm} cm")
        if m.weight_kg is not None:
            body_bits.append(f"体重 {m.weight_kg} kg")
        sub = " · ".join([*body_bits, *([m.note_zh] if m.note_zh else [])])
        entries.append(
            TimelineEntry(
                id=f"milestone:{m.id}",
                kind="milestone",
                occurred_date=m.happened_date,
                sort_ts=f"{m.happened_date}T{m.created_at[11:19] if len(m.created_at) >= 19 else '23:59:59'}",
                title_zh=m.title_zh,
                subtitle_zh=sub,
                badge_zh=MILESTONE_CATEGORY_LABELS.get(m.category, "成长脚印"),
                icon_key=m.icon_key,
                spoken_text=f"{m.title_zh}。{m.note_zh}" if m.note_zh else m.title_zh,
                spoken_lang="zh-CN",
                milestone_id=m.id,
                height_cm=m.height_cm,
                weight_kg=m.weight_kg,
            )
        )

    for st in stickers:
        date_part = st.created_at[:10] if len(st.created_at) >= 10 else app_today().isoformat()
        entries.append(
            TimelineEntry(
                id=f"artwork:{st.id}",
                kind="artwork",
                occurred_date=date_part,
                sort_ts=st.created_at,
                title_zh=f"水彩作品：{st.english_phrase}",
                subtitle_zh="神笔涂色板原创水彩画",
                badge_zh="神笔画作",
                icon_key=st.icon_key or "studio_palette",
                image_url=st.image_url,
                spoken_text=st.english_phrase,
                spoken_lang="en-US",
            )
        )

    for bk in books:
        date_part = bk.created_at[:10] if len(bk.created_at) >= 10 else app_today().isoformat()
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
                spoken_text=bk.pages[0].english_text if bk.pages else bk.title_en,
                spoken_lang="en-US",
                book_id=bk.id,
            )
        )

    mastered_skills = [r for r in mastery if r.level >= 2 and r.last_practiced]
    for rec in mastered_skills:
        date_part = (rec.last_practiced or "")[:10]
        title = _FRIENDLY_SKILL_ZH.get(rec.skill_id)
        if title is None:
            if rec.skill_id.startswith("living_room_en_"):
                title = "客厅实景英语互动"
            elif rec.skill_id.startswith("living_room_"):
                title = "客厅实景数学互动"
            else:
                continue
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
                    spoken_text=ev.reason_zh,
                    spoken_lang="zh-CN",
                )
            )

    entries.sort(key=lambda item: (item.occurred_date, item.sort_ts), reverse=True)
    total_mastered = sum(1 for r in mastery if r.level >= 1)
    return GrowthAlbumResponse(
        child_id=child.id,
        child_name=child.display_name,
        total_entries=len(entries),
        milestone_count=len(milestones),
        artwork_count=len(stickers),
        storybook_count=len(books),
        mastered_skill_count=total_mastered,
        body_growth=_compute_body_snapshot(milestones),
        entries=entries[:100],
    )

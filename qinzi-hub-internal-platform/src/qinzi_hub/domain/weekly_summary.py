"""Pure weekly growth summary builder with 5-domain whole-child balance & shareable parent copy."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from datetime import date, timedelta
from typing import Literal

from pydantic import BaseModel, Field
from qinzi_hub.domain.models import ChildProfile, MasteryRecord, ParentReport, SessionStats
from qinzi_hub.domain.spaced_repetition import ReviewQueueSummary, parse_practiced_date
from qinzi_hub.time_utils import app_today

DevelopmentalDomainKey = Literal[
    "science_math",
    "language_story",
    "art_creation",
    "social_habits",
    "health_outdoor",
]


class DevelopmentalDomainItem(BaseModel):
    """7-day footprint in one of the 5 early-childhood developmental domains (3-6岁发展指南)."""

    domain_key: DevelopmentalDomainKey
    title_zh: str
    active: bool = False
    summary_zh: str = ""


class WeeklyWholeChildSignals(BaseModel):
    """7-day non-quiz creative, reading, habit, and outdoor/growth signals for whole-child balance."""

    artworks_created_7d: int = Field(default=0, ge=0)
    storybooks_activity_7d: int = Field(default=0, ge=0)
    habit_checkins_7d: int = Field(default=0, ge=0)
    outdoor_or_milestones_7d: int = Field(default=0, ge=0)


class WeeklyGrowthSummary(BaseModel):
    """Structured 7-day learning digest with whole-child balance and shareable summary text."""

    child_id: str
    child_name: str
    week_start: str
    week_end: str
    active_days: int = Field(default=0, ge=0, le=7)
    total_elapsed_seconds: int = Field(default=0, ge=0)
    total_completed_missions: int = Field(default=0, ge=0)
    prev_week_elapsed_seconds: int = Field(default=0, ge=0)
    prev_week_completed_missions: int = Field(default=0, ge=0)
    elapsed_delta_seconds: int = 0
    mastered_math_count: int = Field(default=0, ge=0)
    mastered_english_words: int = Field(default=0, ge=0)
    due_review_count: int = Field(default=0, ge=0)
    practiced_this_week_skills: list[str] = Field(default_factory=list)
    developmental_domains: list[DevelopmentalDomainItem] = Field(default_factory=list)
    balance_tip_zh: str = ""
    highlights_zh: list[str] = Field(default_factory=list)
    next_week_focus_zh: list[str] = Field(default_factory=list)
    dinner_table_prompt_zh: str = ""
    share_text_zh: str = ""


def _format_minutes_zh(seconds: int) -> str:
    safe = max(0, seconds)
    if safe == 0:
        return "0 分钟"
    if safe < 60:
        return "不足 1 分钟"
    mins = round(safe / 60)
    if mins < 60:
        return f"{mins} 分钟"
    hours, rem = divmod(mins, 60)
    return f"{hours} 小时" if rem == 0 else f"{hours} 小时 {rem} 分钟"


def _format_mmdd(day: date) -> str:
    return f"{day.month} 月 {day.day} 日"


def _build_whole_child_balance(
    *,
    child: ChildProfile,
    active_days: int,
    elapsed_seconds: int,
    math_practiced_7d: int,
    eng_practiced_7d: int,
    signals: WeeklyWholeChildSignals,
) -> tuple[list[DevelopmentalDomainItem], str]:
    avg_daily_mins = round(elapsed_seconds / 60 / max(1, active_days)) if active_days > 0 else 0
    eye_healthy = active_days > 0 and avg_daily_mins <= (20 if child.age_years < 4.5 else 25)
    health_active = signals.outdoor_or_milestones_7d > 0 or eye_healthy
    health_note = (
        f"户外/成长记录 {signals.outdoor_or_milestones_7d} 次"
        if signals.outdoor_or_milestones_7d > 0
        else (f"日均用眼约 {avg_daily_mins} 分钟" if active_days > 0 else "待记录户外与运动")
    )
    domains = [
        DevelopmentalDomainItem(
            domain_key="science_math",
            title_zh="科学数感",
            active=math_practiced_7d > 0,
            summary_zh=f"体验 {math_practiced_7d} 项算理" if math_practiced_7d else "本周未涉及",
        ),
        DevelopmentalDomainItem(
            domain_key="language_story",
            title_zh="语言听说",
            active=(eng_practiced_7d + signals.storybooks_activity_7d) > 0,
            summary_zh=(
                f"听说 {eng_practiced_7d} 词 · 共读 {signals.storybooks_activity_7d} 次"
                if signals.storybooks_activity_7d > 0
                else (f"磨耳朵 {eng_practiced_7d} 词" if eng_practiced_7d else "可读一本小绘本")
            ),
        ),
        DevelopmentalDomainItem(
            domain_key="art_creation",
            title_zh="艺术创造",
            active=signals.artworks_created_7d > 0,
            summary_zh=(
                f"创作 {signals.artworks_created_7d} 幅水彩画"
                if signals.artworks_created_7d > 0
                else "可涂鸦画一幅故事"
            ),
        ),
        DevelopmentalDomainItem(
            domain_key="social_habits",
            title_zh="社会与习惯",
            active=signals.habit_checkins_7d > 0,
            summary_zh=(
                f"亲子陪伴打卡 {signals.habit_checkins_7d} 次"
                if signals.habit_checkins_7d > 0
                else "可在家庭时光打卡"
            ),
        ),
        DevelopmentalDomainItem(
            domain_key="health_outdoor",
            title_zh="健康与户外",
            active=health_active,
            summary_zh=health_note,
        ),
    ]

    if active_days == 0 and signals.habit_checkins_7d == 0 and signals.artworks_created_7d == 0:
        tip = "全人启蒙重在日常陪伴：不妨从一次户外散步数树叶或睡前 5 分钟绘本共读轻松开始。"
    elif elapsed_seconds >= 900 and signals.habit_checkins_7d == 0 and signals.outdoor_or_milestones_7d == 0:
        tip = "本周线上认知探索很专注！建议周末搭配户外草地跑跳或『家庭时光』实物小习惯，动静结合更护眼。"
    elif avg_daily_mins > 25:
        tip = f"本周日均屏幕专注约 {avg_daily_mins} 分钟，建议拆分为单次 15–20 分钟微探索，留足远眺与自由玩耍时间。"
    elif sum(1 for d in domains if d.active) >= 4:
        tip = "数理、语言、艺术与生活陪伴多维均衡发展，正是学龄前儿童最理想的游戏化成长节奏！"
    else:
        tip = "认知学习之余，可顺手带孩子涂一幅水彩画或在『家庭时光』记一次自主收玩具，丰富多感官体验。"

    return domains, tip


def build_weekly_growth_summary(
    *,
    child: ChildProfile,
    sessions_14d: Sequence[SessionStats],
    mastery: Sequence[MasteryRecord],
    reports: Sequence[ParentReport],
    review_queue: ReviewQueueSummary,
    math_skill_titles: Mapping[str, str],
    vocab_words: Mapping[str, str],
    whole_child: WeeklyWholeChildSignals | None = None,
    as_of: date | None = None,
) -> WeeklyGrowthSummary:
    """Aggregate 7-day activity, week-over-week trends, and whole-child balance recommendations."""
    week_end = as_of or app_today()
    week_start = week_end - timedelta(days=6)
    prev_start = week_start - timedelta(days=7)
    prev_end = week_start - timedelta(days=1)

    this_week = [s for s in sessions_14d if week_start <= s.session_date <= week_end]
    prev_week = [s for s in sessions_14d if prev_start <= s.session_date <= prev_end]

    elapsed = sum(max(0, s.elapsed_seconds) for s in this_week)
    missions = sum(max(0, s.completed_missions) for s in this_week)
    active_days = sum(1 for s in this_week if s.elapsed_seconds > 0 or s.completed_missions > 0)
    prev_elapsed = sum(max(0, s.elapsed_seconds) for s in prev_week)
    prev_missions = sum(max(0, s.completed_missions) for s in prev_week)
    delta_seconds = elapsed - prev_elapsed

    mastered_math = sum(1 for m in mastery if m.domain == "math" and m.level >= 1)
    mastered_eng = sum(
        1 for m in mastery if m.domain == "english" and m.skill_id in vocab_words and m.level >= 1
    )

    practiced_labels: list[str] = []
    seen_labels: set[str] = set()
    math_7d_ids: set[str] = set()
    eng_7d_ids: set[str] = set()
    recent_records = sorted(
        mastery,
        key=lambda m: (m.last_practiced or "", m.level, m.skill_id),
        reverse=True,
    )
    for rec in recent_records:
        practiced_on = parse_practiced_date(rec.last_practiced)
        if practiced_on is None or not (week_start <= practiced_on <= week_end):
            continue
        if rec.domain == "math":
            math_7d_ids.add(rec.skill_id)
            label = math_skill_titles.get(rec.skill_id, rec.skill_id)
        elif rec.domain == "english" and rec.skill_id in vocab_words:
            eng_7d_ids.add(rec.skill_id)
            label = f"英语词 {vocab_words[rec.skill_id]}"
        else:
            if rec.domain == "english":
                eng_7d_ids.add(rec.skill_id)
            label = math_skill_titles.get(rec.skill_id, "")
        if label and label not in seen_labels and len(practiced_labels) < 6:
            seen_labels.add(label)
            practiced_labels.append(label)

    signals = whole_child or WeeklyWholeChildSignals()
    domains, balance_tip = _build_whole_child_balance(
        child=child,
        active_days=active_days,
        elapsed_seconds=elapsed,
        math_practiced_7d=len(math_7d_ids),
        eng_practiced_7d=len(eng_7d_ids),
        signals=signals,
    )

    highlights: list[str] = []
    if active_days > 0:
        trend_note = ""
        if prev_elapsed > 0 and abs(delta_seconds) >= 60:
            sign = "多投入" if delta_seconds > 0 else "少"
            trend_note = f"（比上周{sign} {_format_minutes_zh(abs(delta_seconds))}）"
        highlights.append(
            f"本周活跃 {active_days} 天，累计专注 {_format_minutes_zh(elapsed)}{trend_note}，"
            f"完成 {missions} 轮微闯关。"
        )
    else:
        highlights.append(
            f"本周尚未打卡记录，可从 {child.display_name} 喜欢的绘本或森林剧场轻松玩 5 分钟起步。"
        )

    if practiced_labels:
        highlights.append(f"本周重点体验了：{'、'.join(practiced_labels[:4])}。")
    highlights.append(
        f"当前处于数学 {child.math_stage} / 英语 {child.english_stage}，"
        f"累计点亮数学技能 {mastered_math} 项、熟悉英语词 {mastered_eng} 个。"
    )

    next_focus: list[str] = []
    if review_queue.math_due:
        top_math = "、".join(item.label for item in review_queue.math_due[:2])
        next_focus.append(
            f"数学间隔复习到期 {review_queue.math_due_count} 项：优先玩一次【{top_math}】趁热巩固。"
        )
    if review_queue.english_due:
        top_eng = ", ".join(item.label for item in review_queue.english_due[:3])
        next_focus.append(
            f"英语记忆曲线到期 {review_queue.english_due_count} 词：在听音玩或生活中顺口复现 {top_eng}。"
        )
    if not next_focus:
        next_focus.append(
            "本周已学内容掌握稳固！下周可继续保持每天 10–15 分钟的绘本共读与森林英语对话。"
        )

    dinner_prompt = next(
        (r.dinner_table_prompts[0] for r in reports if r.dinner_table_prompts),
        "🍽️ 晚饭后花 2 分钟让孩子当小老师，讲讲这周最喜欢的一个数学规律或英语小词吧！",
    )
    active_domain_names = " · ".join(d.title_zh for d in domains if d.active) or "待开启"

    share_lines = [
        f"🌱 {child.display_name}本周成长周报（{_format_mmdd(week_start)} – {_format_mmdd(week_end)}）",
        f"• 活跃 {active_days}/7 天 · 累计 {_format_minutes_zh(elapsed)} · 完成 {missions} 轮任务",
        f"• 五维点亮：{active_domain_names}",
        f"• 阶段进度：数学 {child.math_stage}（点亮 {mastered_math} 项）｜英语 {child.english_stage}（熟悉 {mastered_eng} 词）",
        f"• 均衡建议：{balance_tip}",
        f"• 亲子话题：{dinner_prompt}",
    ]

    return WeeklyGrowthSummary(
        child_id=child.id,
        child_name=child.display_name,
        week_start=week_start.isoformat(),
        week_end=week_end.isoformat(),
        active_days=active_days,
        total_elapsed_seconds=elapsed,
        total_completed_missions=missions,
        prev_week_elapsed_seconds=prev_elapsed,
        prev_week_completed_missions=prev_missions,
        elapsed_delta_seconds=delta_seconds,
        mastered_math_count=mastered_math,
        mastered_english_words=mastered_eng,
        due_review_count=review_queue.due_total,
        practiced_this_week_skills=practiced_labels,
        developmental_domains=domains,
        balance_tip_zh=balance_tip,
        highlights_zh=highlights,
        next_week_focus_zh=next_focus,
        dinner_table_prompt_zh=dinner_prompt,
        share_text_zh="\n".join(share_lines),
    )

"""Pure weekly growth summary builder with week-over-week metrics and shareable parent copy."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from datetime import date, timedelta

from pydantic import BaseModel, Field
from qinzi_hub.domain.models import ChildProfile, MasteryRecord, ParentReport, SessionStats
from qinzi_hub.domain.spaced_repetition import ReviewQueueSummary, parse_practiced_date
from qinzi_hub.time_utils import app_today


class WeeklyGrowthSummary(BaseModel):
    """Structured 7-day learning digest with prior-week comparison and shareable summary text."""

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


def build_weekly_growth_summary(
    *,
    child: ChildProfile,
    sessions_14d: Sequence[SessionStats],
    mastery: Sequence[MasteryRecord],
    reports: Sequence[ParentReport],
    review_queue: ReviewQueueSummary,
    math_skill_titles: Mapping[str, str],
    vocab_words: Mapping[str, str],
    as_of: date | None = None,
) -> WeeklyGrowthSummary:
    """Aggregate 7-day activity, week-over-week trends, and actionable parent recommendations."""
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
            label = math_skill_titles.get(rec.skill_id, rec.skill_id)
        elif rec.domain == "english" and rec.skill_id in vocab_words:
            label = f"英语词 {vocab_words[rec.skill_id]}"
        else:
            label = math_skill_titles.get(rec.skill_id, "")
        if label and label not in seen_labels:
            seen_labels.add(label)
            practiced_labels.append(label)
        if len(practiced_labels) >= 6:
            break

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

    share_lines = [
        f"🌱 {child.display_name}本周成长周报（{_format_mmdd(week_start)} – {_format_mmdd(week_end)}）",
        f"• 活跃 {active_days}/7 天 · 累计 {_format_minutes_zh(elapsed)} · 完成 {missions} 轮任务",
        f"• 阶段进度：数学 {child.math_stage}（点亮 {mastered_math} 项）｜英语 {child.english_stage}（熟悉 {mastered_eng} 词）",
        f"• 本周亮点：{highlights[0]}",
        f"• 下周巩固：{next_focus[0]}",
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
        highlights_zh=highlights,
        next_week_focus_zh=next_focus,
        dinner_table_prompt_zh=dinner_prompt,
        share_text_zh="\n".join(share_lines),
    )

"""Deterministic daily 3-step adventure plan backed strictly by real persisted events."""

from __future__ import annotations

from datetime import datetime
from pathlib import Path

from early_learning.orchestrator.daily_plan_activity import (
    PlanBucket,
    _collect_in_conn,
    collect_today_activity,
)
from early_learning.orchestrator.insights import (
    build_child_review_queue,
    build_child_weekly_summary,
)
from pydantic import BaseModel, Field
from qinzi_hub.domain.models import ChildProfile
from qinzi_hub.repository.sqlite_conn import open_sqlite_connection
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.time_utils import app_now


class DailyPlanStep(BaseModel):
    """One 5-minute micro-step inside the child's Daily 3-Step Adventure Plan."""

    step_id: str
    slot_index: int = Field(ge=1, le=3)
    bucket: PlanBucket
    title_zh: str
    subtitle_zh: str
    reason_zh: str
    estimated_minutes: int = 5
    icon_key: str
    target_studio: str
    target_tab: str | None = None
    completed: bool = False
    completed_via_zh: str = ""


class DailyPlanDTO(BaseModel):
    """Today's personalized 3-step plan, micro completion count, and grand-slam bonus status."""

    child_id: str
    plan_date: str
    is_bedtime_window: bool
    greeting_zh: str
    completed_steps: int = Field(ge=0, le=3)
    total_steps: int = 3
    all_completed: bool
    micro_rounds_today: int = 0
    micro_rounds_by_source: dict[str, int] = Field(default_factory=dict)
    bonus_stars: int = 3
    bonus_awarded_now: bool = False
    bonus_already_claimed: bool = False
    steps: list[DailyPlanStep]


def _pick_visible_studio(candidates: list[tuple[str, str | None]], hidden: set[str]) -> tuple[str, str | None]:
    for studio, tab in candidates:
        if studio not in hidden:
            return studio, tab
    return candidates[0]


def _build_math_step(
    child: ChildProfile, label: str, studio_override: str, tab_override: str | None, hidden: set[str]
) -> DailyPlanStep:
    if label and studio_override and studio_override not in hidden:
        return DailyPlanStep(
            step_id="step_math", slot_index=1, bucket="math",
            title_zh=f"温习「{label}」", subtitle_zh="间隔复习到期 · 5 分钟巩固算理",
            reason_zh="优先复习刚刚到期的小本领", icon_key="frog",
            target_studio=studio_override, target_tab=tab_override,
        )
    studio, tab = _pick_visible_studio(
        [("toddler_play", "feed"), ("math", None), ("math_lab", "flash"), ("spatial_time", "clock")]
        if child.age_years <= 4.5
        else [("math_lab", "flash"), ("math", None), ("spatial_time", "clock"), ("toddler_play", "feed")],
        hidden,
    )
    return DailyPlanStep(
        step_id="step_math", slot_index=1, bucket="math",
        title_zh="喂恐龙数一数" if studio == "toddler_play" else "玩一轮数感小实验",
        subtitle_zh="科学数感启蒙 · 5 分钟轻探索", reason_zh="补齐本周科学数感维度",
        icon_key="dino" if studio == "toddler_play" else "num_5",
        target_studio=studio, target_tab=tab,
    )


def _build_english_step(
    child: ChildProfile, label: str, studio_override: str, tab_override: str | None, hidden: set[str]
) -> DailyPlanStep:
    if label and studio_override and studio_override not in hidden:
        return DailyPlanStep(
            step_id="step_english", slot_index=2, bucket="english",
            title_zh=f"听音复习 {label}", subtitle_zh="记忆曲线到期 · 轻松复现",
            reason_zh="优先唤醒快要忘记的英语词", icon_key="apple",
            target_studio=studio_override, target_tab=tab_override,
        )
    studio, tab = _pick_visible_studio(
        [("toddler_english", None), ("vocab_wall", "quiz"), ("english", None), ("phonics_lab", "ear")]
        if child.age_years <= 4.5
        else [("phonics_lab", "family"), ("forest_theater", None), ("vocab_wall", "quiz"), ("english", None)],
        hidden,
    )
    return DailyPlanStep(
        step_id="step_english", slot_index=2, bucket="english",
        title_zh="听歌谣磨耳朵" if studio == "toddler_english" else "自然拼读与英语听说",
        subtitle_zh="语言听说激活 · 5 分钟开口玩", reason_zh="保持每日轻松英语输入",
        icon_key="lion" if studio == "toddler_english" else "kite",
        target_studio=studio, target_tab=tab,
    )


def _build_whole_child_step(
    is_bedtime: bool, inactive_domains: set[str], hidden: set[str]
) -> DailyPlanStep:
    if is_bedtime and "bedtime_nest" not in hidden:
        return DailyPlanStep(
            step_id="step_whole_child", slot_index=3, bucket="whole_child",
            title_zh="故事窝 · 晚安伴睡", subtitle_zh="柔和暗屏伴读 · 帮宝贝安心收心入睡",
            reason_zh="已进入晚间睡前放松时段", icon_key="star", target_studio="bedtime_nest",
        )
    if "art_creation" in inactive_domains and "drawing_book" not in hidden:
        return DailyPlanStep(
            step_id="step_whole_child", slot_index=3, bucket="whole_child",
            title_zh="画一幅魔法涂鸦", subtitle_zh="艺术创造力 · 不限时自由发挥",
            reason_zh="本周艺术创造维度还未点亮", icon_key="studio_palette", target_studio="drawing_book",
        )
    if "language_story" in inactive_domains and "storybook" not in hidden:
        return DailyPlanStep(
            step_id="step_whole_child", slot_index=3, bucket="whole_child",
            title_zh="共读一本小绘本", subtitle_zh="亲子双语伴读 · 温和收尾",
            reason_zh="补齐本周绘本阅读体验", icon_key="studio_storybook", target_studio="storybook",
        )
    studio, _ = _pick_visible_studio(
        [("family_moments", None), ("drawing_book", None), ("storybook", None), ("bedtime_nest", None)],
        hidden,
    )
    meta = {
        "family_moments": ("家庭时光小打卡", "strawberry"),
        "drawing_book": ("画一幅魔法涂鸦", "studio_palette"),
        "storybook": ("共读一本小绘本", "studio_storybook"),
        "bedtime_nest": ("故事窝 · 晚安伴睡", "star"),
    }
    title, icon = meta.get(studio, ("家庭时光小打卡", "strawberry"))
    return DailyPlanStep(
        step_id="step_whole_child", slot_index=3, bucket="whole_child",
        title_zh=title, subtitle_zh="亲子陪伴与习惯 · 温暖收获星星",
        reason_zh="点亮社会习惯与全人陪伴维度", icon_key=icon, target_studio=studio,
    )


def build_daily_plan(
    *,
    db_path: Path,
    repo: SQLiteLearnerRepository,
    stars_store: StarsRepository | None,
    user_id: str,
    child_id: str,
    now: datetime | None = None,
) -> DailyPlanDTO:
    """Compute today's 3-step plan from real completion events and award idempotent +3⭐ slam bonus."""
    child = repo.get_child(user_id, child_id)
    current = now or app_now()
    today = current.date()
    today_iso = today.isoformat()
    is_bedtime = (current.hour, current.minute) >= (20, 30) or current.hour < 5 or current.hour >= child.bedtime_hour
    hidden = set(child.hidden_studios)

    mastery = repo.list_mastery(user_id, child_id)
    review_queue = build_child_review_queue(child_id, mastery, as_of=today)
    weekly = build_child_weekly_summary(repo, user_id, child_id, as_of=today)
    inactive_domains = {d.domain_key for d in weekly.developmental_domains if not d.active}

    math_due = review_queue.math_due[0] if review_queue.math_due else None
    eng_due = review_queue.english_due[0] if review_queue.english_due else None
    math_step = _build_math_step(
        child, math_due.label if math_due else "", math_due.target_studio if math_due else "",
        math_due.target_tab if math_due else None, hidden,
    )
    eng_step = _build_english_step(
        child, eng_due.label if eng_due else "", eng_due.target_studio if eng_due else "",
        eng_due.target_tab if eng_due else None, hidden,
    )
    whole_step = _build_whole_child_step(is_bedtime, inactive_domains, hidden)

    evidence, micro_rounds, by_source, bonus_claimed = collect_today_activity(
        db_path, user_id, child_id, today_iso
    )
    steps = [
        math_step.model_copy(
            update={"completed": "math" in evidence, "completed_via_zh": evidence.get("math", "")}
        ),
        eng_step.model_copy(
            update={"completed": "english" in evidence, "completed_via_zh": evidence.get("english", "")}
        ),
        whole_step.model_copy(
            update={"completed": "whole_child" in evidence, "completed_via_zh": evidence.get("whole_child", "")}
        ),
    ]
    completed_count = sum(1 for s in steps if s.completed)
    all_completed = completed_count == 3

    bonus_awarded_now = False
    bonus_already_claimed = bonus_claimed
    if stars_store is not None and all_completed and not bonus_claimed:
        with open_sqlite_connection(db_path) as conn:
            conn.execute("BEGIN IMMEDIATE")
            rechecked, micro_rounds, by_source, bonus_claimed_now = _collect_in_conn(
                conn, user_id, child_id, today_iso
            )
            evidence = rechecked
            all_completed = all(k in evidence for k in ("math", "english", "whole_child"))
            bonus_already_claimed = bonus_claimed_now
            if all_completed and not bonus_claimed_now:
                res = stars_store.award_stars_in_conn(
                    conn,
                    user_id,
                    child_id,
                    delta=3,
                    source="daily_plan_bonus",
                    source_key=f"daily_plan:{today_iso}",
                    reason_zh=f"完成今日 3 步探险满贯（{today_iso}）",
                    apply_daily_cap=False,
                )
                bonus_awarded_now = res.awarded
                bonus_already_claimed = res.duplicate
            steps = [
                math_step.model_copy(
                    update={"completed": "math" in evidence, "completed_via_zh": evidence.get("math", "")}
                ),
                eng_step.model_copy(
                    update={"completed": "english" in evidence, "completed_via_zh": evidence.get("english", "")}
                ),
                whole_step.model_copy(
                    update={"completed": "whole_child" in evidence, "completed_via_zh": evidence.get("whole_child", "")}
                ),
            ]
            completed_count = sum(1 for s in steps if s.completed)

    bonus_confirmed = bonus_awarded_now or bonus_already_claimed
    greeting = (
        "🌙 睡前放松时光：听一个温柔晚安故事就好啦"
        if is_bedtime
        else (
            "🎉 今日 3 步探险满贯完成，额外 +3⭐ 已入星罐！"
            if (all_completed and bonus_confirmed)
            else (
                "🎉 今日 3 步探险全部完成啦！"
                if all_completed
                else "每天 3 个 5 分钟小步骤，全部完成自动领 +3⭐"
            )
        )
    )
    return DailyPlanDTO(
        child_id=child_id, plan_date=today_iso, is_bedtime_window=is_bedtime,
        greeting_zh=greeting, completed_steps=completed_count, total_steps=3,
        all_completed=all_completed, micro_rounds_today=micro_rounds,
        micro_rounds_by_source=by_source, bonus_stars=3,
        bonus_awarded_now=bonus_awarded_now, bonus_already_claimed=bonus_already_claimed,
        steps=steps,
    )

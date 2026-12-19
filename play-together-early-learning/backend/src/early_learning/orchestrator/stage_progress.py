"""Stage progression goals, vocab mastery matrix & weak-item action overview helpers."""

from __future__ import annotations

from collections.abc import Sequence
from datetime import date
from typing import Literal

from early_learning.curriculum.catalog import (
    CORE_VOCAB,
    MATH_SKILL_TITLES_ZH,
    MATH_SKILLS_BY_STAGE,
    STAGE_UNLOCK_ORDER_ENGLISH,
    STAGE_UNLOCK_ORDER_MATH,
    VOCAB_BY_ID,
)
from early_learning.curriculum.pedagogy import (
    age_stage_ceilings,
    has_unconsolidated_stage_struggle,
)
from early_learning.orchestrator.insights import PHONICS_SKILL_TITLES_ZH
from pydantic import BaseModel, Field
from qinzi_hub.domain.models import ChildProfile, MasteryRecord
from qinzi_hub.domain.spaced_repetition import compute_next_review_date
from qinzi_hub.time_utils import app_today

MATH_STAGE_GOALS_ZH: dict[str, str] = {
    "M0": "1–5 点数、五格一眼识数、比多比少与简单规律",
    "M1": "6–10 十格阵、5/10 的分合、自由分盘与 10 以内加减",
    "M2": "11–20 十进位、青蛙数轴、凑十/破十法、小商店与天平",
    "M3": "一/两步生活应用题、逆向求原来、公平分份与等量代换",
}

ENGLISH_STAGE_GOALS_ZH: dict[str, str] = {
    "E0": "颜色/数字/常见动物等 0 基础听音认图与身体动作响应",
    "E1": "日常高频实物、自然音感知与极简四页双语微绘本共读",
    "E2": "CVC 三字母拼读解码、短元音词族与更多生活场景词汇",
    "E3": "高频视觉词造句、进阶动物/自然词汇与双语故事自主复述",
}

_ENGLISH_THRESHOLDS: dict[str, int] = {"E0": 6, "E1": 14, "E2": 24, "E3": 40}


class StageProgressInfo(BaseModel):
    current_stage: str
    next_stage: str | None = None
    goal_zh: str
    mastered_count: int
    required_count: int
    percent: int = Field(ge=0, le=100)
    age_ceiling: str
    held_by_struggle: bool = False
    ceiling_reached: bool = False


class VocabMatrixItem(BaseModel):
    id: str
    word: str
    category: str
    stage: str
    status: Literal["mastered", "practicing", "needs_review", "unseen"]
    level: int
    streak: int
    wrong_streak: int
    total_attempts: int
    listen_count: int
    needs_review: bool
    next_review_date: str | None = None


class WeakSkillItem(BaseModel):
    domain: Literal["math", "english"]
    skill_id: str
    label: str
    level: int
    wrong_streak: int
    total_attempts: int
    needs_review: bool
    next_review_date: str | None = None


class ParentActionOverview(BaseModel):
    child_id: str
    math_progress: StageProgressInfo
    english_progress: StageProgressInfo
    vocab_summary: dict[str, int]
    vocab_matrix: list[VocabMatrixItem]
    weak_math_skills: list[WeakSkillItem]
    weak_phonics_skills: list[WeakSkillItem]


def _compute_math_progress(child: ChildProfile, mastery: Sequence[MasteryRecord]) -> StageProgressInfo:
    math_map = {m.skill_id: m for m in mastery if m.domain == "math"}
    stage = child.math_stage
    skills = MATH_SKILLS_BY_STAGE.get(stage, [])
    mastered = sum(1 for sid in skills if sid in math_map and math_map[sid].level >= 1)
    required = max(2, len(skills) - 1) if skills else 1
    idx = STAGE_UNLOCK_ORDER_MATH.index(stage) if stage in STAGE_UNLOCK_ORDER_MATH else 0
    next_stage = (
        STAGE_UNLOCK_ORDER_MATH[idx + 1] if idx + 1 < len(STAGE_UNLOCK_ORDER_MATH) else None
    )
    math_ceiling, _ = age_stage_ceilings(child.age_years)
    ceiling_idx = STAGE_UNLOCK_ORDER_MATH.index(math_ceiling)
    held = has_unconsolidated_stage_struggle(skills, math_map)
    return StageProgressInfo(
        current_stage=stage,
        next_stage=next_stage,
        goal_zh=MATH_STAGE_GOALS_ZH.get(stage, ""),
        mastered_count=mastered,
        required_count=required,
        percent=min(100, round(mastered / max(1, required) * 100)),
        age_ceiling=math_ceiling,
        held_by_struggle=held,
        ceiling_reached=next_stage is not None and idx + 1 > ceiling_idx,
    )


def _compute_english_progress(
    child: ChildProfile, mastery: Sequence[MasteryRecord]
) -> StageProgressInfo:
    eng_map = {
        m.skill_id: m for m in mastery if m.domain == "english" and m.skill_id in VOCAB_BY_ID
    }
    stage = child.english_stage
    mastered_total = sum(1 for m in eng_map.values() if m.level >= 1)
    required = _ENGLISH_THRESHOLDS.get(stage, 24)
    stage_vocab = [w.id for w in CORE_VOCAB if w.stage == stage]
    idx = STAGE_UNLOCK_ORDER_ENGLISH.index(stage) if stage in STAGE_UNLOCK_ORDER_ENGLISH else 0
    next_stage = (
        STAGE_UNLOCK_ORDER_ENGLISH[idx + 1] if idx + 1 < len(STAGE_UNLOCK_ORDER_ENGLISH) else None
    )
    _, eng_ceiling = age_stage_ceilings(child.age_years)
    ceiling_idx = STAGE_UNLOCK_ORDER_ENGLISH.index(eng_ceiling)
    held = has_unconsolidated_stage_struggle(stage_vocab, eng_map)
    return StageProgressInfo(
        current_stage=stage,
        next_stage=next_stage,
        goal_zh=ENGLISH_STAGE_GOALS_ZH.get(stage, ""),
        mastered_count=mastered_total,
        required_count=required,
        percent=min(100, round(mastered_total / max(1, required) * 100)),
        age_ceiling=eng_ceiling,
        held_by_struggle=held,
        ceiling_reached=next_stage is not None and idx + 1 > ceiling_idx,
    )


def build_parent_action_overview(
    child: ChildProfile,
    mastery: Sequence[MasteryRecord],
    *,
    as_of: date | None = None,
) -> ParentActionOverview:
    today = as_of or app_today()
    eng_map = {m.skill_id: m for m in mastery if m.domain == "english"}
    vocab_matrix: list[VocabMatrixItem] = []
    counts = {"mastered": 0, "practicing": 0, "needs_review": 0, "unseen": 0}
    for w in CORE_VOCAB:
        rec = eng_map.get(w.id)
        if rec is None or (rec.total_attempts == 0 and rec.listen_count == 0 and rec.level == 0 and not rec.needs_review):
            status: Literal["mastered", "practicing", "needs_review", "unseen"] = "unseen"
        elif rec.needs_review or rec.wrong_streak >= 2:
            status = "needs_review"
        elif rec.level >= 2:
            status = "mastered"
        else:
            status = "practicing"
        counts[status] += 1
        next_due = compute_next_review_date(rec, as_of=today) if rec else None
        vocab_matrix.append(
            VocabMatrixItem(
                id=w.id,
                word=w.word,
                category=w.category,
                stage=w.stage,
                status=status,
                level=rec.level if rec else 0,
                streak=rec.streak if rec else 0,
                wrong_streak=rec.wrong_streak if rec else 0,
                total_attempts=rec.total_attempts if rec else 0,
                listen_count=rec.listen_count if rec else 0,
                needs_review=bool(rec.needs_review) if rec else False,
                next_review_date=next_due.isoformat() if next_due else None,
            )
        )

    weak_math = [
        WeakSkillItem(
            domain="math",
            skill_id=m.skill_id,
            label=MATH_SKILL_TITLES_ZH.get(m.skill_id, m.skill_id),
            level=m.level,
            wrong_streak=m.wrong_streak,
            total_attempts=m.total_attempts,
            needs_review=bool(m.needs_review),
            next_review_date=(
                d.isoformat() if (d := compute_next_review_date(m, as_of=today)) else None
            ),
        )
        for m in mastery
        if m.domain == "math"
        and (m.needs_review or m.wrong_streak >= 1 or (m.level == 0 and m.total_attempts > 0))
    ]
    weak_math.sort(key=lambda x: (-int(x.needs_review), -x.wrong_streak, x.level, x.skill_id))

    weak_phonics = [
        WeakSkillItem(
            domain="english",
            skill_id=m.skill_id,
            label=PHONICS_SKILL_TITLES_ZH[m.skill_id],
            level=m.level,
            wrong_streak=m.wrong_streak,
            total_attempts=m.total_attempts,
            needs_review=bool(m.needs_review),
            next_review_date=(
                d.isoformat() if (d := compute_next_review_date(m, as_of=today)) else None
            ),
        )
        for m in mastery
        if m.domain == "english"
        and m.skill_id in PHONICS_SKILL_TITLES_ZH
        and (m.needs_review or m.wrong_streak >= 1 or (m.level == 0 and m.total_attempts > 0))
    ]
    weak_phonics.sort(key=lambda x: (-int(x.needs_review), -x.wrong_streak, x.level, x.skill_id))

    return ParentActionOverview(
        child_id=child.id,
        math_progress=_compute_math_progress(child, mastery),
        english_progress=_compute_english_progress(child, mastery),
        vocab_summary=counts,
        vocab_matrix=vocab_matrix,
        weak_math_skills=weak_math,
        weak_phonics_skills=weak_phonics,
    )


def select_weak_printable_targets(
    mastery: Sequence[MasteryRecord],
    *,
    math_limit: int,
    english_limit: int,
) -> tuple[list[str], list[str]]:
    """Return prioritized weak math skill IDs and weak English vocab IDs for weak-only sheets."""
    supported_math = {
        sid for pool in MATH_SKILLS_BY_STAGE.values() for sid in pool
    }
    weak_math = [
        m for m in mastery
        if m.domain == "math" and m.skill_id in supported_math
        and (m.needs_review or m.wrong_streak >= 1 or (m.level == 0 and m.total_attempts > 0))
    ]
    weak_math.sort(key=lambda m: (-int(m.needs_review), -m.wrong_streak, m.level, m.skill_id))

    weak_words = [
        m for m in mastery
        if m.domain == "english" and m.skill_id in VOCAB_BY_ID
        and (m.needs_review or m.wrong_streak >= 1 or (m.level == 0 and m.total_attempts > 0))
    ]
    weak_words.sort(key=lambda m: (-int(m.needs_review), -m.wrong_streak, m.level, m.skill_id))
    return (
        [m.skill_id for m in weak_math[:math_limit]],
        [m.skill_id for m in weak_words[:english_limit]],
    )

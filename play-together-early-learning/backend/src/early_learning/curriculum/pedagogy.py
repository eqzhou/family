"""Evidence-based early-childhood pedagogy rules: ZPD, age readiness, CPA & growth mindset."""

from __future__ import annotations

from collections.abc import Callable, Sequence
from datetime import date
from typing import Literal

from early_learning.curriculum.catalog import (
    CORE_VOCAB,
    MATH_SKILLS_BY_STAGE,
    STAGE_UNLOCK_ORDER_ENGLISH,
    STAGE_UNLOCK_ORDER_MATH,
    VOCAB_BY_ID,
    VocabWord,
)
from early_learning.math_engine.models import MathProblem
from qinzi_hub.domain.models import MasteryRecord
from qinzi_hub.domain.spaced_repetition import prioritized_math_review_ids


def age_stage_ceilings(age_years: float) -> tuple[str, str]:
    """Return developmentally appropriate auto-upgrade ceilings (math_stage, english_stage).

    Grounded in Piagetian pre-operational readiness and L2 oral-before-phonics research:
    - < 4.5 yrs: Concrete 1-5 quantity/sorting (M0) & oral comprehension (E0-E1), no abstract carry/CVC.
    - 4.5 - 5.5 yrs: Ten-frame bonds & early teen numbers (up to M2 / E2).
    - >= 5.5 yrs: Full kindergarten-to-G1 transition (up to M3 / E3).
    Parents may always manually select a higher stage; auto-upgrade simply will not push past ceiling.
    """
    if age_years < 4.5:
        return "M0", "E1"
    if age_years < 5.5:
        return "M2", "E2"
    return "M3", "E3"


def recommended_daily_limit_seconds(age_years: float) -> int:
    """Return AAP/WHO-aligned single-session/daily screen-time recommendation in seconds."""
    if age_years < 4.5:
        return 900
    if age_years <= 7.0:
        return 1200
    return 1800


def can_auto_advance_stage(
    current_stage: str,
    candidate_next: str,
    ceiling_stage: str,
    stage_order: tuple[str, ...],
) -> bool:
    """Check whether auto-advancing from current_stage to candidate_next stays within age ceiling."""
    if candidate_next == current_stage:
        return False
    if (
        current_stage not in stage_order
        or candidate_next not in stage_order
        or ceiling_stage not in stage_order
    ):
        return False
    return stage_order.index(candidate_next) <= stage_order.index(ceiling_stage)


def has_unconsolidated_stage_struggle(
    stage_skills: Sequence[str],
    domain_records: dict[str, MasteryRecord],
) -> bool:
    """Hold stage promotion when any skill in the current stage still needs review."""
    return any(
        sid in domain_records
        and (domain_records[sid].needs_review or domain_records[sid].wrong_streak >= 2)
        for sid in stage_skills
    )


def select_zpd_math_skills(
    math_stage: str,
    mastery: Sequence[MasteryRecord],
    count: int = 2,
    *,
    as_of: date | None = None,
) -> list[str]:
    """Select math skills balancing spaced-repetition urgency with a ZPD confidence anchor."""
    supported_skills: set[str] = set()
    for stage, pool in MATH_SKILLS_BY_STAGE.items():
        supported_skills.update(pool)
        if stage == math_stage:
            break

    review_first = prioritized_math_review_ids(
        mastery, supported_math_skills=supported_skills, as_of=as_of
    )
    stage_pool = list(MATH_SKILLS_BY_STAGE.get(math_stage, ["count_1_5", "subitize_5"]))
    records = {m.skill_id: m for m in mastery if m.domain == "math"}
    stage_pool.sort(
        key=lambda sid: (records[sid].level, records[sid].total_attempts)
        if sid in records
        else (0, 0)
    )

    ordered: list[str] = []
    for sid in [*review_first, *stage_pool]:
        if sid not in ordered:
            ordered.append(sid)
        if len(ordered) >= count:
            break

    # ZPD frustration guard: avoid stacking >=3 struggled skills in one mission without an anchor.
    if count >= 3 and len(ordered) >= count:
        struggled_chosen = [
            sid
            for sid in ordered
            if sid in records and (records[sid].needs_review or records[sid].wrong_streak >= 2)
        ]
        if len(struggled_chosen) >= count:
            anchor = next(
                (
                    sid
                    for sid in [*stage_pool, *sorted(supported_skills)]
                    if sid not in ordered[:-1]
                    and sid in records
                    and records[sid].level >= 1
                    and not records[sid].needs_review
                    and records[sid].wrong_streak == 0
                ),
                None,
            )
            if anchor is not None:
                ordered[-1] = anchor

    while len(ordered) < count:
        ordered.append(stage_pool[len(ordered) % len(stage_pool)])
    return ordered


def pick_stage_aligned_cvc_vocab(
    target_word_ids: Sequence[str],
    known_word_ids: set[str],
    rng_choice_fn: Callable[[Sequence[VocabWord]], VocabWord],
) -> VocabWord:
    """Prefer CVC words already in the child's oral/target vocabulary before unseen words."""
    target_cvc = [
        VOCAB_BY_ID[wid]
        for wid in target_word_ids
        if wid in VOCAB_BY_ID and VOCAB_BY_ID[wid].cvc_letters is not None
    ]
    if target_cvc:
        return rng_choice_fn(target_cvc)

    known_cvc = [
        VOCAB_BY_ID[wid]
        for wid in sorted(known_word_ids)
        if wid in VOCAB_BY_ID and VOCAB_BY_ID[wid].cvc_letters is not None
    ]
    if known_cvc:
        return rng_choice_fn(known_cvc)

    early_cvc = [
        w for w in CORE_VOCAB if w.cvc_letters is not None and w.stage in ("E0", "E1", "E2")
    ]
    pool = early_cvc or [w for w in CORE_VOCAB if w.cvc_letters is not None]
    return rng_choice_fn(pool)


def build_growth_mindset_praise(
    domain: Literal["math", "english"],
    kind: str,
    attempt_number: int,
    default_hint_zh: str = "",
) -> str:
    """Praise concrete effort, observation, and self-correction (Carol Dweck process praise)."""
    if domain == "math":
        if attempt_number >= 2:
            return f"认真看图调整方法，自己想出来啦！{default_hint_zh}".strip()
        return f"观察得真仔细！{default_hint_zh}".strip()

    if kind == "cvc_blend":
        if attempt_number >= 2:
            return "慢慢听每个字母音再连起来，自己拼对啦！"
        return "把三个声音稳稳拼出来啦！"
    if attempt_number >= 2:
        return "竖起小耳朵再听一次就找准啦，真会专注观察！"
    return "找对啦！小耳朵听得真清楚！"


def build_misconception_scaffold_zh(
    problem: MathProblem,
    misconception_tag: str,
    attempt_number: int,
) -> str:
    """Provide CPA-grounded diagnostic hints when offline or before worked step 3."""
    idx = min(max(0, attempt_number - 1), len(problem.socratic_hints) - 1)
    base_hint = problem.socratic_hints[idx]
    if attempt_number >= 3:
        return base_hint
    if misconception_tag == "off_by_one_counting" and attempt_number == 1:
        return f"差一点点就对啦！用小手指点着图案一个一个数清楚：{base_hint}"
    if misconception_tag == "tens_place_value_slip" and attempt_number == 1:
        return f"先看看有没有凑满 10 的一整组，再合上旁边的零散个数：{base_hint}"
    return base_hint


__all__ = [
    "STAGE_UNLOCK_ORDER_ENGLISH",
    "STAGE_UNLOCK_ORDER_MATH",
    "age_stage_ceilings",
    "build_growth_mindset_praise",
    "build_misconception_scaffold_zh",
    "can_auto_advance_stage",
    "has_unconsolidated_stage_struggle",
    "pick_stage_aligned_cvc_vocab",
    "recommended_daily_limit_seconds",
    "select_zpd_math_skills",
]

"""Rotating zero-screen living-room Math deck sampler with scene & stage adaptation."""

from __future__ import annotations

import random
import uuid
from collections.abc import Collection

from early_learning.english_engine.director_cards import DirectorCard
from early_learning.english_engine.director_math_data import (
    LIVING_ROOM_MATH_DECK,
    MathCardTemplate,
)


def _normalize_title(raw_title: str) -> str:
    return raw_title.split("：", 1)[-1].strip()


def _format_card(
    tpl: MathCardTemplate,
    *,
    idx: int,
    fav: str,
    math_stage: str,
    rng: random.Random,
    card_label: str | None = None,
) -> DirectorCard:
    n = rng.randint(2, 5) if math_stage == "M0" else rng.randint(6, 10)
    a = rng.randint(3, 5) if math_stage == "M0" else rng.randint(6, 9)
    b = rng.randint(1, 2) if math_stage == "M0" else rng.randint(3, 5)
    if a == b:
        a += 1
    ctx = {"fav": fav, "n": n, "a": a, "b": b}
    prefix = card_label or f"数学卡 {idx + 1}"
    return DirectorCard(
        card_id=f"dir-m{idx + 1}-{uuid.uuid4().hex[:6]}",
        domain="math",
        skill_id=tpl.skill_id,
        title_zh=f"{prefix}：{tpl.title_zh}",
        spoken_english_cue=tpl.spoken_cue,
        parent_script_zh=tpl.script_zh.format(**ctx),
        props_needed_zh=tpl.props_zh.format(**ctx),
        icon_key=tpl.icon_key,
        duration_minutes=tpl.duration_minutes,
        scene_tag=tpl.scene_tag,
        tip_2yo_zh=tpl.tip_2yo_zh,
        tip_4yo_zh=tpl.tip_4yo_zh,
    )


def sample_living_room_math_cards(
    *,
    interests: list[str] | None = None,
    math_stage: str = "M0",
    scene: str = "all",
    exclude_titles: Collection[str] | None = None,
    count: int = 3,
    seed: int | None = None,
) -> list[DirectorCard]:
    """Sample diverse non-repeating math cards filtered by scene and adapted to math_stage."""
    rng = random.Random(seed)
    fav = (interests or ["小恐龙"])[0]
    excluded = {_normalize_title(t) for t in (exclude_titles or ()) if t and t.strip()}

    pool = [
        tpl
        for tpl in LIVING_ROOM_MATH_DECK
        if scene in ("", "all") or tpl.scene_tag == scene
    ]
    if not pool:
        pool = list(LIVING_ROOM_MATH_DECK)

    fresh_pool = [tpl for tpl in pool if tpl.title_zh not in excluded]
    active_pool = fresh_pool if len(fresh_pool) >= min(count, len(pool)) else pool

    by_group: dict[str, list[MathCardTemplate]] = {}
    for tpl in active_pool:
        by_group.setdefault(tpl.domain_group, []).append(tpl)

    groups = list(by_group.keys())
    rng.shuffle(groups)
    chosen: list[MathCardTemplate] = []
    for grp in groups[:count]:
        chosen.append(rng.choice(by_group[grp]))

    if len(chosen) < count:
        leftover = [tpl for tpl in active_pool if tpl not in chosen]
        rng.shuffle(leftover)
        chosen.extend(leftover[: count - len(chosen)])

    return [
        _format_card(tpl, idx=idx, fav=fav, math_stage=math_stage, rng=rng)
        for idx, tpl in enumerate(chosen)
    ]


def swap_one_living_room_math_card(
    *,
    slot_index: int,
    interests: list[str] | None = None,
    math_stage: str = "M0",
    scene: str = "all",
    exclude_titles: Collection[str] | None = None,
    current_title: str = "",
    visible_titles: Collection[str] = (),
    seed: int | None = None,
) -> DirectorCard:
    """Pick one replacement math card staying within ``scene`` and never redrawing ``current_title``."""
    rng = random.Random(seed)
    fav = (interests or ["小恐龙"])[0]
    norm_cur = _normalize_title(current_title)
    visible = {_normalize_title(t) for t in visible_titles if t and t.strip()}
    if norm_cur:
        visible.add(norm_cur)
    excluded = visible | {_normalize_title(t) for t in (exclude_titles or ()) if t and t.strip()}
    pool = [
        tpl
        for tpl in LIVING_ROOM_MATH_DECK
        if scene in ("", "all") or tpl.scene_tag == scene
    ] or list(LIVING_ROOM_MATH_DECK)
    candidates = [tpl for tpl in pool if _normalize_title(tpl.title_zh) not in excluded]
    if not candidates:
        candidates = [tpl for tpl in pool if _normalize_title(tpl.title_zh) not in visible]
    if not candidates and norm_cur:
        candidates = [tpl for tpl in pool if _normalize_title(tpl.title_zh) != norm_cur]
    if not candidates:
        candidates = pool
    tpl = rng.choice(candidates)
    return _format_card(
        tpl,
        idx=slot_index,
        fav=fav,
        math_stage=math_stage,
        rng=rng,
        card_label=f"数学卡 {slot_index + 1}",
    )

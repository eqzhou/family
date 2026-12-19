"""Dedicated zero-screen living-room Director cards separated into Math vs English tracks."""

from __future__ import annotations

import random
import uuid
from collections.abc import Collection, Sequence
from typing import Literal

from early_learning.curriculum.catalog import (
    MATH_SKILL_TITLES_ZH,
    TPR_LIVING_ROOM_TEMPLATES,
)
from early_learning.english_engine.vocabulary import select_i_plus_one_words
from pydantic import BaseModel, Field

DirectorScene = Literal["all", "no_prop", "meal", "toys", "bedtime"]


class DirectorCard(BaseModel):
    """Zero-screen living-room mission card held by Mom/Dad for 3.5yo brother."""

    card_id: str
    domain: Literal["english", "math"]
    skill_id: str
    title_zh: str
    spoken_english_cue: str
    parent_script_zh: str
    props_needed_zh: str
    icon_key: str
    duration_minutes: int = 3
    scene_tag: str = "no_prop"
    tip_2yo_zh: str = ""
    tip_4yo_zh: str = ""
    related_vocab_ids: list[str] = Field(default_factory=list)


def build_director_cards(
    known_word_ids: set[str],
    math_stage: str = "M0",
    interests: list[str] | None = None,
    track: Literal["math", "english", "mixed"] = "mixed",
    seed: int | None = None,
    *,
    english_stage: str = "E0",
    due_word_ids: Sequence[str] | None = None,
    scene: str = "all",
    exclude_titles: Collection[str] | None = None,
    count: int = 3,
) -> list[DirectorCard]:
    """Generate zero-screen living-room cards for Math-only, English-only, or Mixed play."""
    rng = random.Random(seed)
    count_n = rng.randint(2, 5) if math_stage == "M0" else rng.randint(6, 10)

    if track == "math":
        from early_learning.english_engine.director_math_deck import (
            sample_living_room_math_cards,
        )

        return sample_living_room_math_cards(
            interests=interests,
            math_stage=math_stage,
            scene=scene,
            exclude_titles=exclude_titles,
            count=count,
            seed=seed,
        )

    if track == "english":
        from early_learning.english_engine.director_english_deck import (
            sample_living_room_english_cards,
        )

        return sample_living_room_english_cards(
            known_word_ids=known_word_ids,
            due_word_ids=due_word_ids,
            english_stage=english_stage,
            interests=interests,
            scene=scene,
            exclude_titles=exclude_titles,
            count=count,
            seed=seed,
        )

    words = select_i_plus_one_words(
        known_word_ids, stage=english_stage, count=3, seed=seed, due_word_ids=due_word_ids
    )
    tpr_samples = rng.sample(list(TPR_LIVING_ROOM_TEMPLATES), k=2)

    target_w = words.target_words[0]
    return [
        DirectorCard(
            card_id=f"dir-tpr-{uuid.uuid4().hex[:6]}",
            domain="english",
            skill_id="living_room_en_tpr",
            title_zh="第 1 关：听口令做动作",
            spoken_english_cue=tpr_samples[0][0],
            parent_script_zh=f"手机揣手里点播放语音：{tpr_samples[0][1]}",
            props_needed_zh="客厅空地即可，无需道具",
            icon_key="frog",
            duration_minutes=3,
            scene_tag="no_prop",
        ),
        DirectorCard(
            card_id=f"dir-count-{uuid.uuid4().hex[:6]}",
            domain="math",
            skill_id="count_1_5",
            title_zh=f"第 2 关：{MATH_SKILL_TITLES_ZH['count_1_5']}寻宝",
            spoken_english_cue=f"Let's find {count_n} toys and count them together!",
            parent_script_zh=(
                f"请孩子去家里找 **{count_n} 个积木或小勺子**排成一排，"
                f"大人先示范点一个数一个（1 到 {count_n}）。"
            ),
            props_needed_zh=f"{count_n} 块积木或安全餐勺",
            icon_key="star",
            duration_minutes=4,
            scene_tag="toys",
        ),
        DirectorCard(
            card_id=f"dir-vocab-{uuid.uuid4().hex[:6]}",
            domain="english",
            skill_id=target_w.id,
            title_zh=f"第 3 关：声音寻物 · 认识 {target_w.word.upper()}",
            spoken_english_cue=f"Where is {target_w.word}? Look, {target_w.word}!",
            parent_script_zh=f"指着家里实物轻声说 **{target_w.word}**，孩子可以指一指，也可以跟读！",
            props_needed_zh="家中对应颜色玩具或水果",
            icon_key=target_w.icon_key,
            duration_minutes=3,
            scene_tag="toys",
        ),
    ][:count]

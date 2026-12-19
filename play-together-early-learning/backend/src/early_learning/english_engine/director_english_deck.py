"""Sampling & single-card swap for living-room English TPR, routine & chant cards."""

from __future__ import annotations

import random
import uuid
from collections.abc import Collection, Sequence

from early_learning.curriculum.catalog import VOCAB_BY_ID
from early_learning.english_engine.director_cards import DirectorCard
from early_learning.english_engine.director_english_data import (
    ENGLISH_CARD_VOCAB_MAP,
    LIVING_ROOM_ENGLISH_DECK,
)
from early_learning.english_engine.vocabulary import select_i_plus_one_words

# Re-export for prewarm & existing test imports.
_LIVING_ROOM_ENGLISH_DECK = LIVING_ROOM_ENGLISH_DECK
_SCENE_CATEGORY_MAP: dict[str, set[str]] = {
    "routine": {"routine"},
    "food": {"food"},
    "tpr": {"tpr", "chant"},
    "hunt": {"hunt"},
    "bedtime": {"bedtime"},
}


def _build_card(
    entry: tuple[str, str, str, str, str, str, str, int],
    *,
    interest_hint: str = "",
    due_word_id: str | None = None,
    focus_word: str | None = None,
) -> DirectorCard:
    cat, skill_id, title_zh, spoken_en, script_zh, props_zh, icon_key, mins = entry
    scene_tag = "tpr" if cat == "chant" else cat
    vocab_ids = list(ENGLISH_CARD_VOCAB_MAP.get(skill_id, ()))
    spoken = spoken_en
    extra_tip = ""
    if due_word_id and due_word_id in VOCAB_BY_ID:
        due_w = VOCAB_BY_ID[due_word_id]
        if cat == "hunt" and due_w.category in ("color", "object", "body", "home", "animal"):
            spoken = f"{spoken_en} Can you also find {due_w.word}?"
            extra_tip = f" 融入今日待复习词：**{due_w.word}**（{due_w.parent_note_zh}）。"
        elif cat == "food" and due_w.category in ("food", "color"):
            spoken = f"{spoken_en} Let's say {due_w.word}!"
            extra_tip = f" 融入今日待复习词：**{due_w.word}**（{due_w.parent_note_zh}）。"
        else:
            extra_tip = f" 今日待复习词：**{due_w.word}**。"
        if due_w.id not in vocab_ids:
            vocab_ids.append(due_w.id)
    elif focus_word:
        extra_tip = f" 今日顺口高频词：{focus_word}。"
        if focus_word.lower() in VOCAB_BY_ID and focus_word.lower() not in vocab_ids:
            vocab_ids.append(focus_word.lower())

    return DirectorCard(
        card_id=f"dir-en-{uuid.uuid4().hex[:6]}",
        domain="english",
        skill_id=skill_id,
        title_zh=title_zh,
        spoken_english_cue=spoken,
        parent_script_zh=f"{script_zh}{interest_hint}{extra_tip}",
        props_needed_zh=props_zh,
        icon_key=icon_key,
        duration_minutes=mins,
        scene_tag=scene_tag,
        related_vocab_ids=vocab_ids[:5],
    )


def _matching_entries(scene: str) -> list[tuple[str, str, str, str, str, str, str, int]]:
    allowed = _SCENE_CATEGORY_MAP.get(scene)
    if not allowed:
        return list(LIVING_ROOM_ENGLISH_DECK)
    matches = [entry for entry in LIVING_ROOM_ENGLISH_DECK if entry[0] in allowed]
    return matches or list(LIVING_ROOM_ENGLISH_DECK)


def sample_living_room_english_cards(
    *,
    known_word_ids: set[str] | None = None,
    due_word_ids: Sequence[str] | None = None,
    english_stage: str = "E0",
    interests: list[str] | None = None,
    scene: str = "all",
    exclude_titles: Collection[str] | None = None,
    count: int = 3,
    seed: int | None = None,
) -> list[DirectorCard]:
    """Sample diverse zero-screen living-room English cards respecting scene & due words."""
    rng = random.Random(seed)
    excluded = set(exclude_titles or ())
    pool = _matching_entries(scene)
    filtered = [e for e in pool if e[2] not in excluded] or pool

    by_cat: dict[str, list[tuple[str, str, str, str, str, str, str, int]]] = {}
    for entry in filtered:
        by_cat.setdefault(entry[0], []).append(entry)

    cats = list(by_cat.keys())
    rng.shuffle(cats)
    chosen_entries: list[tuple[str, str, str, str, str, str, str, int]] = []
    for cat in cats:
        if len(chosen_entries) >= count:
            break
        chosen_entries.append(rng.choice(by_cat[cat]))
    if len(chosen_entries) < count:
        used_skills = {e[1] for e in chosen_entries}
        leftovers = [e for e in filtered if e[1] not in used_skills]
        rng.shuffle(leftovers)
        chosen_entries.extend(leftovers[: count - len(chosen_entries)])

    spotlight = select_i_plus_one_words(
        known_word_ids or set(),
        stage=english_stage,
        count=3,
        seed=seed,
        due_word_ids=due_word_ids,
    )
    focus_word = spotlight.target_words[0].word if spotlight.target_words else None
    due_list = [wid for wid in (due_word_ids or ()) if wid in VOCAB_BY_ID]
    interest_hint = f"（可顺手带上孩子喜欢的{interests[0]}一起玩）" if interests else ""

    cards: list[DirectorCard] = []
    used_due: set[str] = set()
    for idx, entry in enumerate(chosen_entries):
        due_for_card: str | None = None
        if entry[0] in ("hunt", "food") or idx == 1:
            due_for_card = next((wid for wid in due_list if wid not in used_due), None)
            if due_for_card:
                used_due.add(due_for_card)
        cards.append(
            _build_card(
                entry,
                interest_hint=interest_hint,
                due_word_id=due_for_card,
                focus_word=focus_word if idx == 1 else None,
            )
        )
    return cards


def swap_one_living_room_english_card(
    *,
    known_word_ids: set[str] | None = None,
    due_word_ids: Sequence[str] | None = None,
    english_stage: str = "E0",
    interests: list[str] | None = None,
    scene: str = "all",
    exclude_titles: Collection[str] | None = None,
    current_title: str = "",
    visible_titles: Collection[str] = (),
) -> DirectorCard:
    """Draw a replacement living-room English card excluding currently displayed titles."""
    # Relax history before visible cards, and never redraw the card being replaced.
    titles = {entry[2] for entry in _matching_entries(scene)}
    visible = set(visible_titles) | {current_title}
    excluded = visible.union(exclude_titles or ())
    if not titles - excluded:
        excluded = visible if titles - visible else {current_title}
    if not titles - excluded:
        raise ValueError("这个场景暂时没有其他互动卡")
    cards = sample_living_room_english_cards(
        known_word_ids=known_word_ids,
        due_word_ids=due_word_ids,
        english_stage=english_stage,
        interests=interests,
        scene=scene,
        exclude_titles=excluded,
        count=1,
    )
    return cards[0]

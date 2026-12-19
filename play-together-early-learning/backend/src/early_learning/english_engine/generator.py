"""Zero-foundation English i+1 vocabulary selector and phonics/storybook activity builder."""

from __future__ import annotations

import random
import uuid
from collections.abc import Collection
from typing import Literal

from early_learning.curriculum.catalog import CORE_VOCAB, VOCAB_BY_ID
from early_learning.curriculum.pedagogy import pick_stage_aligned_cvc_vocab
from early_learning.english_engine.director_cards import DirectorCard, build_director_cards
from early_learning.english_engine.phonics_data import (
    build_contextual_listen_sentence,
    build_cvc_phonics_spoken,
)
from early_learning.english_engine.vocabulary import (
    VocabCardDTO,
    WordSelection,
    select_i_plus_one_words,
    to_vocab_dto,
)
from pydantic import BaseModel, Field

__all__ = [
    "DirectorCard", "EnglishActivity", "StoryPageDTO", "VocabCardDTO", "WordSelection",
    "build_default_story_pages", "build_director_cards", "build_english_activity",
    "select_i_plus_one_words", "to_vocab_dto",
]


class StoryPageDTO(BaseModel):
    """Single page of a 4-page i+1 micro picture book."""

    page_number: int
    english_text: str
    highlight_word: str
    icon_key: str
    accent_color: str


class EnglishActivity(BaseModel):
    """Structured English activity for Sister Explorer mode."""

    activity_id: str
    kind: Literal["listen_pick", "cvc_blend", "micro_story", "magic_canvas"]
    spoken_english: str
    coach_intro_zh: str
    answer_word_id: str
    options: list[VocabCardDTO] = Field(default_factory=list)
    cvc_target: VocabCardDTO | None = None
    cvc_missing_index: int | None = None
    cvc_choices: list[str] = Field(default_factory=list)
    story_pages: list[StoryPageDTO] = Field(default_factory=list)
    magic_slots: dict[str, list[VocabCardDTO]] = Field(default_factory=dict)


_VOWEL_LETTERS: tuple[str, ...] = ("a", "e", "i", "o", "u")
_CONSONANT_LETTERS: tuple[str, ...] = (
    "b", "c", "d", "f", "g", "h", "j", "k", "l", "m",
    "n", "p", "r", "s", "t", "v", "w", "z",
)
_STAGE_ALLOWLIST: dict[str, frozenset[str]] = {
    "E0": frozenset({"E0"}),
    "E1": frozenset({"E0", "E1"}),
    "E2": frozenset({"E0", "E1", "E2"}),
    "E3": frozenset({"E0", "E1", "E2", "E3"}),
}
_CONFUSABLE_ONSETS: dict[str, frozenset[str]] = {
    "c": frozenset({"c", "k"}),
    "k": frozenset({"c", "k"}),
}


def _infer_allowed_stages(stage: str | None, pool: list[VocabCardDTO]) -> frozenset[str]:
    if stage and stage in _STAGE_ALLOWLIST:
        return _STAGE_ALLOWLIST[stage]
    highest = "E0"
    order = ("E0", "E1", "E2", "E3")
    for card in pool:
        entry = VOCAB_BY_ID.get(card.id)
        if entry and order.index(entry.stage) > order.index(highest):
            highest = entry.stage
    return _STAGE_ALLOWLIST[highest]


def _build_cvc_quiz_choices(
    letters: tuple[str, str, str], rng: random.Random
) -> tuple[int, list[str]]:
    missing_index = rng.choice([0, 1])
    target_ch = letters[missing_index].lower()
    if missing_index == 1:
        candidates = [ch for ch in _VOWEL_LETTERS if ch != target_ch]
    else:
        banned = _CONFUSABLE_ONSETS.get(target_ch, frozenset({target_ch}))
        candidates = [ch for ch in _CONSONANT_LETTERS if ch not in banned]
    distractors = rng.sample(candidates, 2)
    choices = [target_ch, *distractors]
    rng.shuffle(choices)
    return missing_index, choices


def _pick_listen_pick_options(
    *,
    focus_card: VocabCardDTO,
    pool: list[VocabCardDTO],
    allowed_stages: frozenset[str],
    avoid_option_ids: Collection[str] | None,
    rng: random.Random,
) -> list[VocabCardDTO]:
    # Pull distractors from the wider stage-eligible CORE_VOCAB pool while always
    # deduplicating icon_key and preferring same-category words when available.
    stage_vocab = [
        to_vocab_dto(w)
        for w in CORE_VOCAB
        if w.stage in allowed_stages and w.icon_key != focus_card.icon_key
    ]
    pool_others = [w for w in pool if w.icon_key != focus_card.icon_key]
    same_cat: dict[str, VocabCardDTO] = {}
    other_cat: dict[str, VocabCardDTO] = {}

    for candidate in [*rng.sample(stage_vocab, len(stage_vocab)), *rng.sample(pool_others, len(pool_others))]:
        bucket = same_cat if candidate.category == focus_card.category else other_cat
        if candidate.icon_key not in same_cat and candidate.icon_key not in other_cat:
            bucket[candidate.icon_key] = candidate

    ordered_candidates = [
        *rng.sample(list(same_cat.values()), len(same_cat)),
        *rng.sample(list(other_cat.values()), len(other_cat)),
    ]
    if len(ordered_candidates) < 2:
        for word in rng.sample(CORE_VOCAB, len(CORE_VOCAB)):
            if word.icon_key == focus_card.icon_key:
                continue
            if all(c.icon_key != word.icon_key for c in ordered_candidates):
                ordered_candidates.append(to_vocab_dto(word))
            if len(ordered_candidates) >= 2:
                break

    avoided_set = frozenset(avoid_option_ids) if avoid_option_ids else None
    chosen: list[VocabCardDTO] = []
    if len(ordered_candidates) >= 2:
        # Try several draws that prefer same-category yet avoid repeating the previous 3-option set.
        same_list = list(same_cat.values())
        for _ in range(8):
            if len(same_list) >= 2:
                pair = rng.sample(same_list, 2)
            elif len(same_list) == 1 and other_cat:
                pair = [same_list[0], rng.choice(list(other_cat.values()))]
            else:
                pair = rng.sample(ordered_candidates, 2)
            candidate_ids = frozenset([focus_card.id, pair[0].id, pair[1].id])
            if avoided_set is None or candidate_ids != avoided_set:
                chosen = pair
                break
        if not chosen:
            chosen = ordered_candidates[:2]
    options = [focus_card, *chosen]
    rng.shuffle(options)
    return options


def build_default_story_pages(words: WordSelection) -> list[StoryPageDTO]:
    """Deterministic 4-page i+1 micro picture-book fallback when offline."""
    pool = words.target_words
    edible_ids = {"apple", "banana", "milk", "egg", "strawberry", "watermelon"}
    animal = next((w for w in pool if w.category == "animal"), to_vocab_dto(VOCAB_BY_ID["rabbit"]))
    color = next((w for w in pool if w.category == "color"), to_vocab_dto(VOCAB_BY_ID["red"]))
    food = next((w for w in pool if w.id in edible_ids), to_vocab_dto(VOCAB_BY_ID["apple"]))
    action = next((w for w in pool if w.category == "action"), to_vocab_dto(VOCAB_BY_ID["jump"]))

    article = "an" if color.word[:1].lower() in "aeiou" else "a"
    return [
        StoryPageDTO(
            page_number=1,
            english_text=f"Hello, little {animal.word}!",
            highlight_word=animal.word,
            icon_key=animal.icon_key,
            accent_color=animal.color_hex,
        ),
        StoryPageDTO(
            page_number=2,
            english_text=f"I see {color.word} {food.word}!"
            if food.word == "milk"
            else f"I see {article} {color.word} {food.word}.",
            highlight_word=color.word,
            icon_key=food.icon_key,
            accent_color=color.color_hex,
        ),
        StoryPageDTO(
            page_number=3,
            english_text=f"One, two, three, {action.word}!",
            highlight_word=action.word,
            icon_key=action.icon_key,
            accent_color=action.color_hex,
        ),
        StoryPageDTO(
            page_number=4,
            english_text=f"Yummy {food.word}! Happy {animal.word}!",
            highlight_word=food.word,
            icon_key=animal.icon_key,
            accent_color=food.color_hex,
        ),
    ]


def build_english_activity(
    kind: Literal["listen_pick", "cvc_blend", "micro_story", "magic_canvas"],
    words: WordSelection,
    child_name: str = "宝贝",
    focus_index: int = 0,
    seed: int | None = None,
    *,
    known_word_ids: set[str] | None = None,
    stage: str | None = None,
    avoid_option_ids: Collection[str] | None = None,
) -> EnglishActivity:
    """Build a zero-Chinese-translation English interactive step."""
    rng = random.Random(seed)
    aid = f"eng-{kind}-{uuid.uuid4().hex[:8]}"

    if kind == "cvc_blend":
        picked_vocab = pick_stage_aligned_cvc_vocab(
            [w.id for w in words.target_words],
            known_word_ids or set(words.review_word_ids),
            rng.choice,
        )
        dto = to_vocab_dto(picked_vocab)
        letters = picked_vocab.cvc_letters or ("c", "a", "t")
        missing_index, choices = _build_cvc_quiz_choices(letters, rng)
        return EnglishActivity(
            activity_id=aid,
            kind="cvc_blend",
            spoken_english=build_cvc_phonics_spoken(letters, picked_vocab.word),
            coach_intro_zh="自然拼读积木：先听发音，选出空缺的字母拼出单词，也可以点字母听自然音！",
            answer_word_id=dto.id,
            cvc_target=dto,
            cvc_missing_index=missing_index,
            cvc_choices=choices,
        )

    if kind == "micro_story":
        pages = build_default_story_pages(words)
        return EnglishActivity(
            activity_id=aid,
            kind="micro_story",
            spoken_english=" ".join(p.english_text for p in pages),
            coach_intro_zh=f"专属 {child_name} 的 4 页有声英语绘本！点任意单词或喇叭都能听发音～",
            answer_word_id=pages[0].highlight_word,
            story_pages=pages,
        )

    if kind == "magic_canvas":
        numbers = [to_vocab_dto(VOCAB_BY_ID[k]) for k in ("one", "two", "three", "four")]
        colors = [to_vocab_dto(VOCAB_BY_ID[k]) for k in ("red", "blue", "yellow", "green", "pink")]
        nouns = [to_vocab_dto(VOCAB_BY_ID[k]) for k in ("rabbit", "cat", "duck", "bear", "star")]
        return EnglishActivity(
            activity_id=aid,
            kind="magic_canvas",
            spoken_english="two yellow ducks",
            coach_intro_zh="英语魔法绘画本！拼一句英文咒语，让 AI 为你画出专属绘本插画！",
            answer_word_id="magic_done",
            magic_slots={"numbers": numbers, "colors": colors, "nouns": nouns},
        )

    pool = words.target_words
    focus_card = pool[focus_index % len(pool)]
    allowed_stages = _infer_allowed_stages(stage, pool)
    options = _pick_listen_pick_options(
        focus_card=focus_card,
        pool=pool,
        allowed_stages=allowed_stages,
        avoid_option_ids=avoid_option_ids,
        rng=rng,
    )

    return EnglishActivity(
        activity_id=aid,
        kind="listen_pick",
        spoken_english=build_contextual_listen_sentence(
            focus_card.word, focus_card.category, variant_idx=focus_index
        ),
        coach_intro_zh="听一听，点一点你听到的那张图。",
        answer_word_id=focus_card.id,
        options=options,
    )

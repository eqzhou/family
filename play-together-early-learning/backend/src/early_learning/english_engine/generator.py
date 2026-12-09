"""Zero-foundation English i+1 vocabulary selector and phonics/storybook activity builder."""

from __future__ import annotations

import random
import uuid
from typing import Literal

from early_learning.curriculum.catalog import CORE_VOCAB, VOCAB_BY_ID, VocabWord
from early_learning.english_engine.phonics_data import (
    build_contextual_listen_sentence,
    build_cvc_phonics_spoken,
)
from pydantic import BaseModel, Field


class VocabCardDTO(BaseModel):
    """Child-facing picture-sound card (zero Chinese text shown to child!)."""

    id: str
    word: str
    category: str
    icon_key: str
    color_hex: str
    phonics_sound: str
    cvc_letters: list[str] = Field(default_factory=list)


class WordSelection(BaseModel):
    """Result of i+1 selection (~80% known review + ~20% new target words)."""

    target_words: list[VocabCardDTO]
    review_word_ids: list[str]
    new_word_ids: list[str]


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
    story_pages: list[StoryPageDTO] = Field(default_factory=list)
    magic_slots: dict[str, list[VocabCardDTO]] = Field(default_factory=dict)


def to_vocab_dto(w: VocabWord) -> VocabCardDTO:
    return VocabCardDTO(
        id=w.id,
        word=w.word,
        category=w.category,
        icon_key=w.icon_key,
        color_hex=w.color_hex,
        phonics_sound=w.phonics_sound,
        cvc_letters=list(w.cvc_letters) if w.cvc_letters else [],
    )


def select_i_plus_one_words(
    known_word_ids: set[str],
    stage: str = "E0",
    count: int = 5,
    seed: int | None = None,
) -> WordSelection:
    """Select ~80% known review words + ~20% new words, handling 0-word cold start safely."""
    rng = random.Random(seed)
    safe_count = max(3, count)
    allowed_stages = {"E0"}
    if stage in ("E1", "E2", "E3"):
        allowed_stages.add("E1")
    if stage in ("E2", "E3"):
        allowed_stages.add("E2")

    stage_pool = [w for w in CORE_VOCAB if w.stage in allowed_stages]
    known_pool = [VOCAB_BY_ID[wid] for wid in sorted(known_word_ids) if wid in VOCAB_BY_ID]
    unseen_pool = [w for w in stage_pool if w.id not in known_word_ids]
    if not unseen_pool:
        unseen_pool = [w for w in CORE_VOCAB if w.id not in known_word_ids]

    desired_new = 1 if len(known_pool) >= safe_count - 1 else max(1, safe_count - len(known_pool))
    desired_review = safe_count - desired_new

    chosen_review = rng.sample(known_pool, min(desired_review, len(known_pool)))
    remaining_needed = safe_count - len(chosen_review)
    if seed is None and len(unseen_pool) > remaining_needed:
        chosen_new = rng.sample(unseen_pool[: min(12, len(unseen_pool))], remaining_needed)
    else:
        chosen_new = unseen_pool[:remaining_needed]

    combined = chosen_review + chosen_new
    return WordSelection(
        target_words=[to_vocab_dto(w) for w in combined],
        review_word_ids=[w.id for w in chosen_review],
        new_word_ids=[w.id for w in chosen_new],
    )


def build_default_story_pages(words: WordSelection) -> list[StoryPageDTO]:
    """Deterministic 4-page i+1 micro picture-book fallback when offline."""
    pool = words.target_words
    animal = next((w for w in pool if w.category == "animal"), to_vocab_dto(VOCAB_BY_ID["rabbit"]))
    color = next((w for w in pool if w.category == "color"), to_vocab_dto(VOCAB_BY_ID["red"]))
    food = next((w for w in pool if w.category == "food"), to_vocab_dto(VOCAB_BY_ID["apple"]))
    action = next((w for w in pool if w.category == "action"), to_vocab_dto(VOCAB_BY_ID["jump"]))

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
            english_text=f"I see a {color.word} {food.word}.",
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
) -> EnglishActivity:
    """Build a zero-Chinese-translation English interactive step."""
    rng = random.Random(seed)
    aid = f"eng-{kind}-{uuid.uuid4().hex[:8]}"

    if kind == "cvc_blend":
        cvc_candidates = [w for w in CORE_VOCAB if w.cvc_letters is not None]
        picked_vocab = rng.choice(cvc_candidates)
        dto = to_vocab_dto(picked_vocab)
        letters = picked_vocab.cvc_letters or ("c", "a", "t")
        return EnglishActivity(
            activity_id=aid,
            kind="cvc_blend",
            spoken_english=build_cvc_phonics_spoken(letters, picked_vocab.word),
            coach_intro_zh="自然拼读积木：依次点亮三个字母听自然发音，拼出整个单词吧！",
            answer_word_id=dto.id,
            cvc_target=dto,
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
    distractors = [w for w in pool if w.id != focus_card.id]
    if len(distractors) < 2:
        extras = [to_vocab_dto(w) for w in CORE_VOCAB if w.id != focus_card.id][:2]
        distractors.extend(extras)
    options = [focus_card, *rng.sample(distractors, min(2, len(distractors)))]
    rng.shuffle(options)

    return EnglishActivity(
        activity_id=aid,
        kind="listen_pick",
        spoken_english=build_contextual_listen_sentence(
            focus_card.word, focus_card.category, variant_idx=focus_index
        ),
        coach_intro_zh="竖起小耳朵听英文整句，拍一拍对应的图画卡吧（不看中文直接听懂）！",
        answer_word_id=focus_card.id,
        options=options,
    )


# Re-export DirectorCard & build_director_cards for clean backwards compatibility
from early_learning.english_engine.director_cards import (  # noqa: E402, F401
    DirectorCard,
    build_director_cards,
)

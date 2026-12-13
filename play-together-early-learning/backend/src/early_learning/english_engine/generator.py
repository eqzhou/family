"""Zero-foundation English i+1 vocabulary selector and phonics/storybook activity builder."""

from __future__ import annotations

import random
import uuid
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
    story_pages: list[StoryPageDTO] = Field(default_factory=list)
    magic_slots: dict[str, list[VocabCardDTO]] = Field(default_factory=dict)


def build_default_story_pages(words: WordSelection) -> list[StoryPageDTO]:
    """Deterministic 4-page i+1 micro picture-book fallback when offline."""
    pool = words.target_words
    edible_ids = {"apple", "banana", "milk", "egg"}
    animal = next((w for w in pool if w.category == "animal"), to_vocab_dto(VOCAB_BY_ID["rabbit"]))
    color = next((w for w in pool if w.category == "color"), to_vocab_dto(VOCAB_BY_ID["red"]))
    food = next((w for w in pool if w.id in edible_ids), to_vocab_dto(VOCAB_BY_ID["apple"]))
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
            english_text=f"I see {color.word} {food.word}!"
            if food.word == "milk"
            else f"I see a {color.word} {food.word}.",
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
    # Several vocabulary entries share an illustration. Hidden labels must not
    # leave the child choosing between two visually identical cards.
    distractors = {w.icon_key: w for w in pool if w.icon_key != focus_card.icon_key}
    if len(distractors) < 2:
        for word in rng.sample(CORE_VOCAB, len(CORE_VOCAB)):
            if word.stage == "E0" and word.icon_key != focus_card.icon_key:
                distractors.setdefault(word.icon_key, to_vocab_dto(word))
            if len(distractors) >= 2:
                break
    options = [focus_card, *rng.sample(list(distractors.values()), 2)]
    rng.shuffle(options)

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

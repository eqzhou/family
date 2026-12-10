"""Stage-aware vocabulary selection shared by learner activities and parent-led cards."""

import random

from early_learning.curriculum.catalog import CORE_VOCAB, VocabWord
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

    if stage == "E3":
        allowed_stages.add("E3")

    stage_pool = [w for w in CORE_VOCAB if w.stage in allowed_stages]
    known_pool = [w for w in stage_pool if w.id in known_word_ids]
    unseen_pool = [w for w in stage_pool if w.id not in known_word_ids]
    desired_review = min(len(known_pool), safe_count - int(bool(unseen_pool)))
    chosen_review = rng.sample(known_pool, desired_review)
    chosen_new = rng.sample(unseen_pool, min(len(unseen_pool), safe_count - desired_review))
    combined = chosen_review + chosen_new
    return WordSelection(
        target_words=[to_vocab_dto(w) for w in combined],
        review_word_ids=[w.id for w in chosen_review],
        new_word_ids=[w.id for w in chosen_new],
    )

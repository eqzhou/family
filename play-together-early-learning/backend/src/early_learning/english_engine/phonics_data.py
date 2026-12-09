"""Science-of-Reading phonics phoneme TTS cues and whole-sentence comprehension templates."""

from __future__ import annotations

# Phoneme-oriented TTS cues so OpenAI TTS speaks pure LETTER SOUNDS (not letter names see/ay/tee!)
PHONICS_LETTER_SOUND_TTS: dict[str, str] = {
    "a": "ah",
    "b": "buh",
    "c": "kuh",
    "d": "duh",
    "e": "eh",
    "f": "fff",
    "g": "guh",
    "h": "huh",
    "i": "ih",
    "j": "juh",
    "k": "kuh",
    "l": "lll",
    "m": "mmm",
    "n": "nnn",
    "o": "aw",
    "p": "puh",
    "q": "kwuh",
    "r": "rrr",
    "s": "sss",
    "t": "tuh",
    "u": "uh",
    "v": "vvv",
    "w": "wuh",
    "x": "ks",
    "y": "yuh",
    "z": "zzz",
}

# Natural spoken English chunks by word category so kids hear whole-sentence comprehensible input
SENTENCE_CHUNKS_BY_CATEGORY: dict[str, tuple[str, ...]] = {
    "animal": (
        "Look! I see a cute little {word}! Can you tap the {word}?",
        "Hello, little {word}! Where is the happy {word}?",
    ),
    "color": (
        "I spy something {word}! Can you touch the color {word}?",
        "Let's paint with {word}! Find {word}!",
    ),
    "food": (
        "Mmm, yummy! I want a {word}, please! Tap the {word}!",
        "Look on the table! Can you find the {word}?",
    ),
    "number": (
        "Let's count together! Can you find number {word}?",
        "Point to number {word}! {word}!",
    ),
    "action": (
        "Ready, set, {word}! Which picture shows {word}?",
        "Let's move our body and {word}! Tap {word}!",
    ),
    "body_family": (
        "Wiggle and touch your {word}! Find {word}!",
        "Where are your {word}? Tap {word}!",
    ),
}


def build_cvc_phonics_spoken(letters: tuple[str, str, str], whole_word: str) -> str:
    """Build a natural phoneme-blending TTS cue instead of letter names."""
    sounds = [PHONICS_LETTER_SOUND_TTS.get(ch.lower(), ch) for ch in letters]
    return f"{sounds[0]}... {sounds[1]}... {sounds[2]}... {whole_word}!"


def build_contextual_listen_sentence(word: str, category: str, variant_idx: int = 0) -> str:
    """Wrap a target vocabulary word inside natural comprehensible-input English sentences."""
    templates = SENTENCE_CHUNKS_BY_CATEGORY.get(
        category, ("Listen! Can you find {word}? {word}!",)
    )
    tpl = templates[variant_idx % len(templates)]
    return tpl.format(word=word)

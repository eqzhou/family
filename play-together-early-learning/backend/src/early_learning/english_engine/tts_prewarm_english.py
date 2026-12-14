"""Exhaustive fixed English TTS clip catalog for OpenAI frontier voice prewarming."""

from __future__ import annotations

import re
from collections.abc import Iterable
from dataclasses import dataclass

from early_learning.curriculum.catalog import CORE_VOCAB
from early_learning.english_engine.director_english_deck import _LIVING_ROOM_ENGLISH_DECK
from early_learning.english_engine.phonics_data import (
    PHONICS_LETTER_SOUND_TTS,
    build_contextual_listen_sentence,
    build_cvc_phonics_spoken,
)
from early_learning.english_engine.roleplay_catalog import ROLEPLAY_SCENARIOS

_ENCORE_PROMPT = "Encore! Want to play one more fun line together?"
_ENCORE_FOLLOWUP = "What fun surprise shall we play next on our stage?"
_WORD_TRIM_RE = re.compile(r"^[^a-zA-Z']+|[^a-zA-Z']+$")
_SIMPLE_WORD_TRIM_RE = re.compile(r"^[^a-zA-Z]+|[^a-zA-Z]+$")

_TODDLER_PICTURE_CUES: tuple[tuple[str, str], ...] = (
    ("duck", "Quack, quack! Where is the yellow duck? Tap the duck!"),
    ("cat", "Meow, meow! Can you find the cute cat? Tap the cat!"),
    ("dog", "Woof, woof! Point to the happy dog! Dog!"),
    ("frog", "Ribbit, ribbit! Where is the green frog? Tap the frog!"),
    ("bear", "Grrr! Look for the big brown bear! Bear!"),
    ("rabbit", "Hop, hop! Find the cute pink rabbit! Rabbit!"),
    ("apple", "Yummy! Where is the red apple? Tap the apple!"),
    ("banana", "Yummy! Can you touch the yellow banana? Banana!"),
    ("car", "Vroom, vroom! Find the little blue car! Car!"),
    ("bus", "Beep, beep! Tap the big yellow bus! Bus!"),
    ("sun", "Look up! Where is the bright warm sun? Sun!"),
    ("star", "Twinkle, twinkle! Tap the shiny yellow star! Star!"),
)

_TODDLER_RHYTHM_CHANTS: tuple[str, ...] = (
    "Green frog, green frog, jump, jump, jump! One, two, three, jump!",
    "Yellow duck, yellow duck, quack, quack, quack! Swim, swim, swim in the sunny pond!",
    "Clap your hands! Clap, clap, clap! Wave your hands! Wave, wave, wave! Now STOP!",
    "Big brown bear, stomp, stomp, stomp! Sleepy bear, shhh, go to sleep!",
    "Yellow bus, beep, beep, beep! Wheels go round and round, all through the town!",
    "Twinkle, twinkle, little star! Open and shut your hands! Goodnight, sweet star!",
)

_LETTER_PHONICS_26: tuple[tuple[str, str, str], ...] = (
    ("ah", "ah, ah, apple!", "apple"),
    ("buh", "buh, buh, bear!", "bear"),
    ("kuh", "kuh, kuh, cat!", "cat"),
    ("duh", "duh, duh, duck!", "duck"),
    ("eh", "eh, eh, egg!", "egg"),
    ("fff", "fff, fff, fish!", "fish"),
    ("guh", "guh, guh, goat!", "goat"),
    ("huh", "huh, huh, hat!", "hat"),
    ("ih", "ih, ih, igloo!", "igloo"),
    ("juh", "juh, juh, jump!", "jump"),
    ("kuh", "kuh, kuh, kite!", "kite"),
    ("lll", "lll, lll, lion!", "lion"),
    ("mmm", "mmm, mmm, milk!", "milk"),
    ("nnn", "nnn, nnn, nose!", "nose"),
    ("aw", "aw, aw, octopus!", "octopus"),
    ("puh", "puh, puh, pig!", "pig"),
    ("kwuh", "kwuh, kwuh, queen!", "queen"),
    ("rrr", "rrr, rrr, rabbit!", "rabbit"),
    ("sss", "sss, sss, sun!", "sun"),
    ("tuh", "tuh, tuh, ten!", "ten"),
    ("uh", "uh, uh, umbrella!", "umbrella"),
    ("vvv", "vvv, vvv, van!", "van"),
    ("wuh", "wuh, wuh, watermelon!", "watermelon"),
    ("cks", "cks, cks, fox!", "fox"),
    ("yuh", "yuh, yuh, yellow!", "yellow"),
    ("zzz", "zzz, zzz, zebra!", "zebra"),
)

_RHYME_PAIRS: tuple[tuple[str, str], ...] = (
    ("cat", "hat"),
    ("dog", "frog"),
    ("sun", "run"),
    ("hen", "ten"),
    ("fox", "box"),
    ("car", "star"),
)

_BEGINNING_ROUNDS: tuple[tuple[str, str, str], ...] = (
    ("sss", "sun", "star"),
    ("buh", "bear", "bus"),
    ("duh", "duck", "dog"),
    ("fff", "fish", "fox"),
    ("kuh", "cat", "cup"),
    ("rrr", "rabbit", "run"),
)

_CVC_MEMBERS: tuple[tuple[str, str, str, str], ...] = (
    ("kuh", "at", "cat", "A red cat sat in a hat!"),
    ("huh", "at", "hat", "Look! A big hat for my cat!"),
    ("duh", "ogg", "dog", "The happy dog can jog!"),
    ("fff rrr", "ogg", "frog", "A green frog hops on a log!"),
    ("sss", "unn", "sun", "Look up! A big yellow sun!"),
    ("rrr", "unn", "run", "We can run in the warm sun!"),
    ("huh", "enn", "hen", "A little red hen has ten eggs!"),
    ("tuh", "enn", "ten", "Count to ten with the red hen!"),
    ("fff", "ocks", "fox", "A little fox is in the box!"),
    ("buh", "ocks", "box", "Open the big box for the fox!"),
    ("buh", "ugg", "bug", "A tiny red bug is on a rug!"),
    ("kuh", "upp", "cup", "A blue cup of warm milk!"),
    ("buh", "uss", "bus", "Beep beep! A big yellow bus!"),
)

_SIGHT_WORDS: tuple[str, ...] = (
    "I", "We", "You", "Look!", "My",
    "see", "like", "can", "is", "in", "on", "jump",
    "a", "the", "big", "little", "red", "yellow",
    "cat", "duck", "dog", "apple", "hat", "box",
)

_SIGHT_MISSIONS: tuple[str, ...] = (
    "I see a red apple",
    "I like the yellow duck",
    "Look! My cat is in the box",
    "We see a big dog",
    "My little cat can jump",
    "Look! A red hat is on the box",
)

_DRAWING_CHIPS: tuple[str, ...] = (
    "one", "two", "three", "four",
    "yellow", "red", "blue", "green", "pink", "purple",
    "duck", "rabbit", "cat", "bear", "dog", "frog", "star",
    "by a sunny pond", "in a flower garden", "under a rainbow", "on a soft cloud",
    "two yellow ducks", "two yellow ducks by a sunny pond", "Great job!",
)


@dataclass(frozen=True, slots=True)
class FixedSpeechClip:
    """One deterministic audio clip to synthesize into the disk TTS cache."""

    text: str
    voice: str
    style: str
    speed: float = 1.0


def collect_fixed_english_clips(
    *,
    extra_english_stories: Iterable[str] = (),
    extra_phrases: Iterable[str] = (),
) -> list[FixedSpeechClip]:
    """Enumerate all fixed English clips across Theater, Phonics, Vocab, Toddler, Drawing, & Books."""
    seen: set[FixedSpeechClip] = set()
    ordered: list[FixedSpeechClip] = []

    def _add(text: str, voice: str = "marin", style: str = "auto", speed: float = 1.0) -> None:
        normalized = " ".join(text.strip().split())
        if not normalized:
            return
        clip = FixedSpeechClip(text=normalized, voice=voice, style=style, speed=speed)
        if clip not in seen:
            seen.add(clip)
            ordered.append(clip)

    def _add_words(sentence: str, voice: str = "marin", style: str = "auto", keep_ap: bool = False) -> None:
        pattern = _WORD_TRIM_RE if keep_ap else _SIMPLE_WORD_TRIM_RE
        for tok in sentence.strip().split():
            cleaned = pattern.sub("", tok) or tok
            _add(cleaned, voice, style)

    # 1. Forest Theater (8 shows × 3 acts + clickable words + co-star + finale + encore + replies)
    for sc in ROLEPLAY_SCENARIOS:
        for act in sc.acts:
            _add(act.prompt_en, sc.host_voice, sc.tts_style)
            _add_words(act.prompt_en, sc.host_voice, sc.tts_style, keep_ap=True)
            if act.co_star_cue_en:
                _add(act.co_star_cue_en, sc.co_star_voice, sc.tts_style)
            for qr in act.quick_replies:
                _add(qr.label_en, "coral", "kid_cheerful")
        _add(sc.finale_line_en, sc.host_voice, sc.tts_style)
        _add(_ENCORE_PROMPT, sc.host_voice, sc.tts_style)
        _add(_ENCORE_FOLLOWUP, sc.host_voice, sc.tts_style)

    # 2. Core 72 vocab words + listen quiz prompts + 144 contextual sentences + CVC blends
    for word in CORE_VOCAB:
        _add(word.word, "marin", "auto")
        _add(f"Find: {word.word}!", "marin", "auto")
        _add(f"Awesome! {word.word}!", "marin", "auto")
        _add(f"Listen again: {word.word}!", "marin", "auto")
        for variant in (0, 1):
            _add(build_contextual_listen_sentence(word.word, word.category, variant), "marin", "auto")
        if word.cvc_letters is not None:
            _add(build_cvc_phonics_spoken(word.cvc_letters, word.word), "marin", "phonics_clear")
            for ch in word.cvc_letters:
                _add(PHONICS_LETTER_SOUND_TTS.get(ch.lower(), ch), "marin", "phonics_clear")

    # 3. 18 Brother living-room English cards
    for entry in _LIVING_ROOM_ENGLISH_DECK:
        _add(entry[3], "marin", "auto")

    # 4. Toddler English picture hunt, celebrations, and 6 lively rhythm chants
    for word, cue in _TODDLER_PICTURE_CUES:
        _add(cue, "marin", "auto")
        _add(f"Yay! {word}! Great job!", "marin", "auto")
    for chant in _TODDLER_RHYTHM_CHANTS:
        _add(chant, "marin", "theater_lively")

    # 5. Phonics Lab: 26 Letter Sounds, Phonemic Ear, CVC Word Families, Sight Words
    for cue, chant, anchor in _LETTER_PHONICS_26:
        _add(cue, "marin", "phonics_clear")
        _add(chant, "marin", "phonics_clear")
        _add(f"Listen! {chant} Which letter says {cue}?", "marin", "phonics_clear")
        _add(f"Yes! {chant}", "marin", "phonics_clear")
        _add(anchor, "marin", "auto")

    for anchor, match in _RHYME_PAIRS:
        _add(f"Listen! {anchor}... {anchor}! Which picture rhymes with {anchor}?", "marin", "phonics_clear")
        _add(f"{anchor}, {anchor}!", "marin", "phonics_clear")
        _add(f"Awesome! {anchor} and {match} rhyme!", "marin", "phonics_clear")
        _add(anchor, "marin", "auto")
        _add(match, "marin", "auto")
    _rhyme_words = tuple({w for pair in _RHYME_PAIRS for w in pair})
    for anchor, _ in _RHYME_PAIRS:
        for opt_word in _rhyme_words:
            if opt_word != anchor:
                _add(f"{opt_word}... listen again! {anchor}!", "marin", "phonics_clear")

    for cue, anchor, match in _BEGINNING_ROUNDS:
        _add(f"Listen! {cue}, {cue}, {anchor}! Which one starts with {cue}?", "marin", "phonics_clear")
        _add(f"{cue}, {cue}, {anchor}!", "marin", "phonics_clear")
        _add(f"Yay! {cue}, {anchor}! {cue}, {match}!", "marin", "phonics_clear")
    _begin_words = tuple({w for _, a, m in _BEGINNING_ROUNDS for w in (a, m)})
    for cue, anchor, match in _BEGINNING_ROUNDS:
        for opt_word in _begin_words:
            if opt_word != match:
                _add(f"{opt_word}... listen again! {cue}, {anchor}!", "marin", "phonics_clear")

    for onset_cue, rime_cue, word, sentence in _CVC_MEMBERS:
        _add(onset_cue, "marin", "phonics_clear")
        _add(rime_cue, "marin", "phonics_clear")
        _add(word, "marin", "phonics_clear")
        _add(f"{word}!", "marin", "phonics_clear")
        _add(f"Awesome! {word}!", "marin", "phonics_clear")
        _add(sentence, "marin", "story_en")
        _add_words(sentence, "marin", "auto")

    for tile in _SIGHT_WORDS:
        _add(tile, "marin", "auto")
    for mission in _SIGHT_MISSIONS:
        _add(mission, "marin", "auto")
        _add(f"Bravo! {mission}!", "marin", "auto")

    # 6. Magic Drawing Book chips & saved DB storybooks/stickers
    for chip in _DRAWING_CHIPS:
        _add(chip, "marin", "auto")
    for story_line in extra_english_stories:
        _add(story_line, "marin", "story_en")
        _add_words(story_line, "marin", "auto")
    for phrase in extra_phrases:
        _add(phrase, "marin", "auto")

    return ordered

"""Fixed-phrase frontier TTS pre-warming for Forest Theater, vocab wall, and toddler English."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass

from early_learning.curriculum.catalog import CORE_VOCAB
from early_learning.english_engine.director_english_deck import _LIVING_ROOM_ENGLISH_DECK
from early_learning.english_engine.roleplay_catalog import ROLEPLAY_SCENARIOS
from qinzi_hub.gateway.tts_cache import CachedTTSService

_ENCORE_PROMPT = "Encore! Want to play one more fun line together?"

_TODDLER_FIXED_LINES: tuple[str, ...] = (
    "Quack, quack! Where is the yellow duck? Tap the duck!",
    "Meow, meow! Can you find the cute cat? Tap the cat!",
    "Woof, woof! Point to the happy dog! Dog!",
    "Ribbit, ribbit! Where is the green frog? Tap the frog!",
    "Grrr! Look for the big brown bear! Bear!",
    "Hop, hop! Find the cute pink rabbit! Rabbit!",
    "Yummy! Where is the red apple? Tap the apple!",
    "Yummy! Can you touch the yellow banana? Banana!",
    "Vroom, vroom! Find the little blue car! Car!",
    "Beep, beep! Tap the big yellow bus! Bus!",
    "Look up! Where is the bright warm sun? Sun!",
    "Twinkle, twinkle! Tap the shiny yellow star! Star!",
    "Green frog, green frog, jump, jump, jump! One, two, three, jump up high!",
    "Yellow duck, yellow duck, quack, quack, quack! Swim, swim, swim in the sunny pond!",
    "Clap your hands! Clap, clap, clap! Spin around! Spin, spin, spin! Now STOP!",
    "Big brown bear, stomp, stomp, stomp! Sleepy bear, shhh, go to sleep!",
    "Yellow bus, beep, beep, beep! Wheels go round and round, all through the town!",
    "Twinkle, twinkle, little star! Open and shut your hands! Goodnight, sweet star!",
)


@dataclass(frozen=True, slots=True)
class FixedSpeechClip:
    """One deterministic audio clip to synthesize into the disk TTS cache."""

    text: str
    voice: str
    style: str
    speed: float = 1.0


def collect_fixed_speech_clips() -> list[FixedSpeechClip]:
    """Enumerate all fixed theater, vocab, toddler, and living-room English clips without duplicates."""
    seen: set[FixedSpeechClip] = set()
    ordered: list[FixedSpeechClip] = []

    def _add(text: str, voice: str, style: str, speed: float = 1.0) -> None:
        normalized = " ".join(text.strip().split())
        if not normalized:
            return
        clip = FixedSpeechClip(text=normalized, voice=voice, style=style, speed=speed)
        if clip not in seen:
            seen.add(clip)
            ordered.append(clip)

    # 1. All 8 Forest Theater 3-act plays (host lines, co-star cheers, finale, encore, quick replies)
    for sc in ROLEPLAY_SCENARIOS:
        for act in sc.acts:
            _add(act.prompt_en, sc.host_voice, sc.tts_style)
            if act.co_star_cue_en:
                _add(act.co_star_cue_en, sc.co_star_voice, sc.tts_style)
            for qr in act.quick_replies:
                _add(qr.label_en, "coral", "kid_cheerful")
        _add(sc.finale_line_en, sc.host_voice, sc.tts_style)
        _add(_ENCORE_PROMPT, sc.host_voice, sc.tts_style)

    # 2. Core 48 visual word-bank words
    for word in CORE_VOCAB:
        _add(word.word, "marin", "auto")

    # 3. 18 Brother zero-screen living-room English cards
    for entry in _LIVING_ROOM_ENGLISH_DECK:
        _add(entry[3], "marin", "auto")

    # 4. Toddler picture hunt & 6 rhythm chants
    for line in _TODDLER_FIXED_LINES:
        _add(line, "marin", "auto")

    return ordered


def prewarm_fixed_speech_cache(
    tts_service: CachedTTSService,
    *,
    max_workers: int = 4,
) -> tuple[int, int]:
    """Concurrently synthesize all fixed clips into CachedTTSService; returns (succeeded, total)."""
    clips = collect_fixed_speech_clips()

    def _synth(clip: FixedSpeechClip) -> bool:
        data = tts_service.speak(
            clip.text,
            voice=clip.voice,
            speed=clip.speed,
            style=clip.style,
        )
        return bool(data)

    with ThreadPoolExecutor(max_workers=max(1, max_workers)) as pool:
        results = list(pool.map(_synth, clips))
    return sum(results), len(clips)

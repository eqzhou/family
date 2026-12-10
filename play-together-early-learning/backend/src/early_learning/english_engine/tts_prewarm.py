"""Fixed-phrase frontier TTS pre-warming coordinator (English OpenAI + Chinese local Qwen3-TTS)."""

from __future__ import annotations

import json
import sqlite3
from collections.abc import Iterable
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from early_learning.english_engine.tts_prewarm_chinese import collect_fixed_chinese_clips
from early_learning.english_engine.tts_prewarm_english import (
    FixedSpeechClip,
    collect_fixed_english_clips,
)
from qinzi_hub.gateway.tts_cache import CachedTTSService

__all__ = [
    "FixedSpeechClip",
    "collect_fixed_chinese_clips",
    "collect_fixed_english_clips",
    "collect_fixed_speech_clips",
    "load_db_media_texts",
    "prewarm_fixed_speech_cache",
]


def load_db_media_texts(db_path: Path) -> tuple[list[str], list[str], list[str]]:
    """Read saved storybooks and stickers from SQLite as (en_stories, zh_stories, sticker_phrases)."""
    if not db_path.is_file():
        return [], [], []
    en_stories: list[str] = []
    zh_stories: list[str] = []
    sticker_phrases: list[str] = []
    conn = sqlite3.connect(str(db_path))
    try:
        cur = conn.cursor()
        tables = {row[0] for row in cur.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if "storybooks" in tables:
            for (payload_json,) in cur.execute("SELECT payload_json FROM storybooks"):
                book = json.loads(payload_json)
                for page in book.get("pages", []):
                    en = str(page.get("english_text") or "").strip()
                    zh = str(page.get("chinese_caption") or "").strip()
                    if en:
                        en_stories.append(en)
                    if zh:
                        zh_stories.append(zh)
        if "stickers" in tables:
            for (phrase,) in cur.execute("SELECT english_phrase FROM stickers"):
                cleaned = str(phrase or "").strip()
                if cleaned:
                    sticker_phrases.append(cleaned)
    finally:
        conn.close()
    return en_stories, zh_stories, sticker_phrases


def collect_fixed_speech_clips(
    *,
    extra_english_stories: Iterable[str] = (),
    extra_phrases: Iterable[str] = (),
) -> list[FixedSpeechClip]:
    """Enumerate all fixed English clips for OpenAI frontier TTS prewarming."""
    return collect_fixed_english_clips(
        extra_english_stories=extra_english_stories,
        extra_phrases=extra_phrases,
    )


def prewarm_fixed_speech_cache(
    tts_service: CachedTTSService,
    *,
    max_workers: int = 4,
    db_path: Path | None = None,
    include_chinese_counting: bool = False,
) -> tuple[int, int]:
    """Concurrently synthesize all fixed English clips (plus optional counting digits) into cache."""
    en_stories, _, sticker_phrases = load_db_media_texts(db_path) if db_path else ([], [], [])
    clips = collect_fixed_speech_clips(
        extra_english_stories=en_stories,
        extra_phrases=sticker_phrases,
    )
    if include_chinese_counting:
        for num in range(0, 21):
            clips.append(FixedSpeechClip(text=str(num), voice="marin", style="story_zh", speed=1.0))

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

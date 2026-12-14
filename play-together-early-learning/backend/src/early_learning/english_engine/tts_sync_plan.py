"""Incremental bilingual TTS prewarm planner with strict shared vs per-user cache isolation."""

from __future__ import annotations

import json
import re
import sqlite3
from collections.abc import Collection, Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

from early_learning.english_engine.tts_prewarm_chinese import collect_fixed_chinese_clips
from early_learning.english_engine.tts_prewarm_english import collect_fixed_english_clips
from qinzi_hub.gateway.tts_cache import tts_cache_key

CacheScope = Literal["shared", "user"]
TTSEngineKind = Literal["openai", "local_zh"]

_SIMPLE_WORD_TRIM_RE = re.compile(r"^[^a-zA-Z]+|[^a-zA-Z]+$")
STORYBOOK_NARRATION_SPEEDS: tuple[float, ...] = (1.0, 0.8)


@dataclass(frozen=True, slots=True)
class PlannedAudioClip:
    """Single deterministic TTS clip mapped to its exact cache bucket and synthesis engine."""

    scope: CacheScope
    user_id: str | None
    engine: TTSEngineKind
    digest: str
    text: str
    voice: str
    style: str
    speed: float
    source_tag: str

    @property
    def bucket_key(self) -> str:
        return "_shared" if self.scope == "shared" else (self.user_id or "unknown")


@dataclass(frozen=True, slots=True)
class BucketCoverage:
    """Hit-rate summary for one cache bucket (_shared or a specific user_id)."""

    bucket: str
    total: int
    present: int
    missing_openai: int
    missing_local_zh: int

    @property
    def hit_ratio(self) -> float:
        return 1.0 if self.total == 0 else self.present / self.total


def _make_clip(
    *,
    scope: CacheScope,
    user_id: str | None,
    engine: TTSEngineKind,
    text: str,
    voice: str,
    style: str,
    speed: float,
    source_tag: str,
) -> PlannedAudioClip | None:
    normalized = " ".join(text.strip().split())
    if not normalized:
        return None
    digest = tts_cache_key(normalized, voice=voice, speed=speed, style=style)
    return PlannedAudioClip(
        scope=scope,
        user_id=user_id,
        engine=engine,
        digest=digest,
        text=normalized,
        voice=voice,
        style=style,
        speed=round(speed, 2),
        source_tag=source_tag,
    )


def _dedupe_clips(clips: Sequence[PlannedAudioClip]) -> list[PlannedAudioClip]:
    seen: set[tuple[str, str]] = set()
    ordered: list[PlannedAudioClip] = []
    for clip in clips:
        key = (clip.bucket_key, clip.digest)
        if key not in seen:
            seen.add(key)
            ordered.append(clip)
    return ordered


def collect_shared_curriculum_plan(*, include_counting_digits: bool = True) -> list[PlannedAudioClip]:
    """Enumerate all fixed shared-curriculum clips destined for ``tts_cache/_shared``."""
    planned: list[PlannedAudioClip] = []

    for clip in collect_fixed_english_clips():
        item = _make_clip(
            scope="shared",
            user_id=None,
            engine="openai",
            text=clip.text,
            voice=clip.voice,
            style=clip.style,
            speed=clip.speed,
            source_tag="curriculum_en",
        )
        if item is not None:
            planned.append(item)

    if include_counting_digits:
        for digit in range(0, 101):
            item = _make_clip(
                scope="shared",
                user_id=None,
                engine="local_zh",
                text=str(digit),
                voice="marin",
                style="story_zh",
                speed=1.0,
                source_tag="counting_zh",
            )
            if item is not None:
                planned.append(item)

    for clip in collect_fixed_chinese_clips():
        item = _make_clip(
            scope="shared",
            user_id=None,
            engine="local_zh",
            text=clip.text,
            voice=clip.voice,
            style=clip.style,
            speed=clip.speed,
            source_tag="curriculum_zh",
        )
        if item is not None:
            planned.append(item)

    return _dedupe_clips(planned)


def collect_user_content_plan(
    db_path: Path,
    *,
    user_ids: Collection[str] | None = None,
    speeds: Sequence[float] = STORYBOOK_NARRATION_SPEEDS,
) -> list[PlannedAudioClip]:
    """Enumerate per-user storybook and sticker clips strictly isolated under ``tts_cache/<user_id>``."""
    if not db_path.is_file():
        return []
    planned: list[PlannedAudioClip] = []
    conn = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True, timeout=15.0)
    try:
        cur = conn.cursor()
        tables = {
            row[0] for row in cur.execute("SELECT name FROM sqlite_master WHERE type='table'")
        }
        if "storybooks" in tables:
            for uid, payload_json in cur.execute("SELECT user_id, payload_json FROM storybooks"):
                user_id = str(uid or "").strip()
                if not user_id or (user_ids is not None and user_id not in user_ids):
                    continue
                book = json.loads(payload_json)
                for page in book.get("pages", []):
                    en_text = str(page.get("english_text") or "").strip()
                    zh_text = str(page.get("chinese_caption") or "").strip()
                    for speed in speeds:
                        if en_text:
                            item = _make_clip(
                                scope="user",
                                user_id=user_id,
                                engine="openai",
                                text=en_text,
                                voice="marin",
                                style="story_en",
                                speed=speed,
                                source_tag="storybook_en",
                            )
                            if item is not None:
                                planned.append(item)
                            for tok in en_text.split():
                                word = _SIMPLE_WORD_TRIM_RE.sub("", tok) or tok
                                w_item = _make_clip(
                                    scope="user",
                                    user_id=user_id,
                                    engine="openai",
                                    text=word,
                                    voice="marin",
                                    style="auto",
                                    speed=speed,
                                    source_tag="storybook_word",
                                )
                                if w_item is not None:
                                    planned.append(w_item)
                        if zh_text:
                            zh_item = _make_clip(
                                scope="user",
                                user_id=user_id,
                                engine="local_zh",
                                text=zh_text,
                                voice="marin",
                                style="story_zh",
                                speed=speed,
                                source_tag="storybook_zh",
                            )
                            if zh_item is not None:
                                planned.append(zh_item)
                    if en_text and 0.8 in speeds:
                        bedtime_item = _make_clip(
                            scope="user",
                            user_id=user_id,
                            engine="openai",
                            text=en_text,
                            voice="marin",
                            style="theater_bedtime",
                            speed=0.8,
                            source_tag="storybook_bedtime_en",
                        )
                        if bedtime_item is not None:
                            planned.append(bedtime_item)
        if "stickers" in tables:
            for uid, phrase in cur.execute("SELECT user_id, english_phrase FROM stickers"):
                user_id = str(uid or "").strip()
                if not user_id or (user_ids is not None and user_id not in user_ids):
                    continue
                item = _make_clip(
                    scope="user",
                    user_id=user_id,
                    engine="openai",
                    text=str(phrase or ""),
                    voice="marin",
                    style="auto",
                    speed=1.0,
                    source_tag="sticker_en",
                )
                if item is not None:
                    planned.append(item)
    finally:
        conn.close()
    return _dedupe_clips(planned)


def scan_local_cache_digests(cache_root: Path) -> dict[str, set[str]]:
    """Index existing non-empty MP3 stems per subdirectory under ``cache_root``."""
    inventory: dict[str, set[str]] = {}
    if not cache_root.is_dir():
        return inventory
    for bucket_dir in cache_root.iterdir():
        if not bucket_dir.is_dir():
            continue
        digests = {
            p.stem for p in bucket_dir.glob("*.mp3") if p.is_file() and p.stat().st_size >= 512
        }
        inventory[bucket_dir.name] = digests
    return inventory


def compute_missing_clips(
    plan: Sequence[PlannedAudioClip],
    *,
    existing_by_bucket: Mapping[str, set[str]],
) -> list[PlannedAudioClip]:
    """Return only clips whose digest is absent from both their target bucket and ``_shared``."""
    shared_digests = existing_by_bucket.get("_shared", set())
    missing: list[PlannedAudioClip] = []
    for clip in plan:
        bucket_digests = existing_by_bucket.get(clip.bucket_key, set())
        if clip.digest in bucket_digests:
            continue
        if clip.scope == "user" and clip.digest in shared_digests:
            continue
        missing.append(clip)
    return missing


def summarize_cache_coverage(
    plan: Sequence[PlannedAudioClip],
    *,
    existing_by_bucket: Mapping[str, set[str]],
) -> list[BucketCoverage]:
    """Summarize cache coverage and missing engine counts per bucket."""
    by_bucket: dict[str, list[PlannedAudioClip]] = {}
    for clip in plan:
        by_bucket.setdefault(clip.bucket_key, []).append(clip)

    missing_set = {
        (c.bucket_key, c.digest)
        for c in compute_missing_clips(plan, existing_by_bucket=existing_by_bucket)
    }
    summaries: list[BucketCoverage] = []
    for bucket in sorted(by_bucket, key=lambda b: (b != "_shared", b)):
        items = by_bucket[bucket]
        miss_en = sum(
            1 for c in items if (bucket, c.digest) in missing_set and c.engine == "openai"
        )
        miss_zh = sum(
            1 for c in items if (bucket, c.digest) in missing_set and c.engine == "local_zh"
        )
        total = len(items)
        summaries.append(
            BucketCoverage(
                bucket=bucket,
                total=total,
                present=total - miss_en - miss_zh,
                missing_openai=miss_en,
                missing_local_zh=miss_zh,
            )
        )
    return summaries

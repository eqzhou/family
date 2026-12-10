"""Disk-backed SHA-256 audio cache for instant zero-cost TTS replay across devices."""

from __future__ import annotations

import hashlib
import os
import uuid
from pathlib import Path

from qinzi_hub.gateway.llm_gateway import LLMGateway


def tts_cache_key(
    text: str,
    *,
    voice: str = "marin",
    speed: float = 1.0,
    style: str = "auto",
) -> str:
    """Return the deterministic v2 28-char SHA-256 disk cache stem for a TTS clip."""
    normalized = " ".join(text.strip().split())
    clean_style = style.strip().lower() or "auto"
    key_raw = f"v2|{voice}|{clean_style}|{speed:.2f}|{normalized}"
    return hashlib.sha256(key_raw.encode()).hexdigest()[:28]


class CachedTTSService:
    """Caches synthesized MP3 clips on disk keyed by (text, voice, style, speed)."""

    def __init__(self, gateway: LLMGateway, cache_dir: Path) -> None:
        self._gateway = gateway
        self._cache_dir = cache_dir
        self._cache_dir.mkdir(parents=True, exist_ok=True)

    def speak(
        self,
        text: str,
        *,
        voice: str = "marin",
        speed: float = 1.0,
        style: str = "auto",
    ) -> bytes | None:
        normalized = " ".join(text.strip().split())
        if not normalized:
            return None

        clean_style = style.strip().lower() or "auto"
        digest = tts_cache_key(normalized, voice=voice, speed=speed, style=clean_style)
        cache_file = self._cache_dir / f"{digest}.mp3"

        if cache_file.is_file():
            try:
                cached_bytes = cache_file.read_bytes()
                if cached_bytes:
                    return cached_bytes
            except OSError:
                pass

        try:
            fresh = self._gateway.speak(normalized, voice=voice, speed=speed, style=clean_style)
        except TypeError:
            fresh = self._gateway.speak(normalized, voice=voice, speed=speed)
        if fresh:
            tmp_file = self._cache_dir / f".{digest}.{uuid.uuid4().hex[:8]}.tmp"
            try:
                tmp_file.write_bytes(fresh)
                os.replace(tmp_file, cache_file)
            except OSError:
                tmp_file.unlink(missing_ok=True)
        return fresh

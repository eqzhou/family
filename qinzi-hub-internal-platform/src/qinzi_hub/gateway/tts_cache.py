"""Disk-backed SHA-256 audio cache with optional read-only shared curriculum fallback."""

from __future__ import annotations

import hashlib
import os
import re
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

from qinzi_hub.gateway.llm_gateway import LLMGateway

_SHA256_STEM_RE = re.compile(r"^[0-9a-f]{28}$")
CacheSource = Literal["none", "user", "shared"]


@dataclass(frozen=True, slots=True)
class TTSLookupResult:
    """Result of a cached TTS synthesis request including cache hit metadata."""

    audio: bytes | None
    from_cache: bool
    cache_source: CacheSource = "none"
    expressive: bool = True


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


def _read_cached_mp3(directory: Path, digest: str) -> bytes | None:
    """Read `<digest>.mp3` strictly within `directory`, blocking traversal and outside symlinks."""
    if not _SHA256_STEM_RE.fullmatch(digest):
        return None
    try:
        base = directory.resolve(strict=True)
    except OSError:
        return None
    if not base.is_dir():
        return None
    candidate_raw = base / f"{digest}.mp3"
    try:
        candidate = candidate_raw.resolve(strict=True)
    except OSError:
        return None
    if candidate.parent != base or not candidate.is_file():
        return None
    try:
        data = candidate.read_bytes()
    except OSError:
        return None
    return data if data else None


class CachedTTSService:
    """Caches synthesized MP3 clips per user with optional read-only shared prewarm fallback."""

    def __init__(
        self,
        gateway: LLMGateway,
        cache_dir: Path,
        shared_cache_dir: Path | None = None,
    ) -> None:
        self._gateway = gateway
        self._cache_dir = cache_dir
        self._shared_cache_dir = shared_cache_dir
        self._cache_dir.mkdir(parents=True, exist_ok=True)

    @property
    def cache_dir(self) -> Path:
        return self._cache_dir

    @property
    def shared_cache_dir(self) -> Path | None:
        return self._shared_cache_dir

    def speak_with_meta(
        self,
        text: str,
        *,
        voice: str = "marin",
        speed: float = 1.0,
        style: str = "auto",
    ) -> TTSLookupResult:
        """Resolve audio from user cache -> read-only shared cache -> upstream gateway."""
        normalized = " ".join(text.strip().split())
        if not normalized:
            return TTSLookupResult(audio=None, from_cache=False, cache_source="none")

        clean_style = style.strip().lower() or "auto"
        digest = tts_cache_key(normalized, voice=voice, speed=speed, style=clean_style)

        user_hit = _read_cached_mp3(self._cache_dir, digest)
        if user_hit is not None:
            return TTSLookupResult(audio=user_hit, from_cache=True, cache_source="user")

        if self._shared_cache_dir is not None:
            shared_hit = _read_cached_mp3(self._shared_cache_dir, digest)
            if shared_hit is not None:
                return TTSLookupResult(audio=shared_hit, from_cache=True, cache_source="shared")

        fresh: bytes | None = None
        expressive = True
        detailed_speak = getattr(self._gateway, "speak_detailed", None)
        if callable(detailed_speak):
            detailed = detailed_speak(normalized, voice=voice, speed=speed, style=clean_style)
            if detailed is not None:
                fresh, expressive = detailed
        else:
            try:
                fresh = self._gateway.speak(normalized, voice=voice, speed=speed, style=clean_style)
            except TypeError:
                fresh = self._gateway.speak(normalized, voice=voice, speed=speed)

        if fresh and expressive:
            cache_file = self._cache_dir / f"{digest}.mp3"
            tmp_file = self._cache_dir / f".{digest}.{uuid.uuid4().hex[:8]}.tmp"
            try:
                tmp_file.write_bytes(fresh)
                os.replace(tmp_file, cache_file)
            except OSError:
                tmp_file.unlink(missing_ok=True)
        return TTSLookupResult(
            audio=fresh,
            from_cache=False,
            cache_source="none",
            expressive=expressive,
        )

    def speak(
        self,
        text: str,
        *,
        voice: str = "marin",
        speed: float = 1.0,
        style: str = "auto",
    ) -> bytes | None:
        """Return MP3 bytes (from cache or freshly synthesized), preserving legacy signature."""
        return self.speak_with_meta(text, voice=voice, speed=speed, style=style).audio

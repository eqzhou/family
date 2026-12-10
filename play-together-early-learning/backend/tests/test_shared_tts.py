"""Shared prewarm audio is free to users and runtime writes remain private."""

from pathlib import Path

import pytest
from auth_api_support import accounts
from early_learning.english_engine import tts_prewarm
from early_learning.english_engine.tts_prewarm_english import FixedSpeechClip
from pytest import MonkeyPatch
from qinzi_hub.gateway.tts_cache import CachedTTSService, tts_cache_key


def test_shared_and_user_audio_hits_are_free_and_dynamic_audio_is_private(tmp_path: Path) -> None:
    _, alice, bob, admin, member, gateway = accounts(tmp_path)
    root = tmp_path / "tts_cache"
    shared = root / "_shared"
    shared.mkdir(parents=True)
    key = tts_cache_key("fixed lesson")
    (shared / f"{key}.mp3").write_bytes(b"shared audio")
    path = "/api/speech/tts"
    for client in (alice, bob):
        hit = client.post(path, json={"text": "fixed lesson"})
        assert hit.content == b"shared audio"
        assert hit.headers["Cache-Control"] == "private, max-age=86400"
        assert client.get("/api/auth/me").json()["quota"]["ai_calls"] == 0
    assert gateway.tts == 0
    assert bob.post(path, json={"text": "my private story"}).content == b"audio"
    assert bob.post(path, json={"text": "my private story"}).content == b"audio"
    assert gateway.tts == 1 and bob.get("/api/auth/me").json()["quota"]["tts_calls"] == 1
    assert len(list(shared.iterdir())) == 1
    private_key = tts_cache_key("my private story")
    assert (root / member["id"] / f"{private_key}.mp3").is_file()
    service = CachedTTSService(gateway, root / member["id"], shared)
    assert service.speak_with_meta("fixed lesson").cache_source == "shared"
    assert service.speak_with_meta("fixed lesson").from_cache
    assert service.speak_with_meta("my private story").cache_source == "user"
    # A local user override takes precedence over shared curriculum audio.
    (root / admin["id"] / f"{key}.mp3").write_bytes(b"user audio")
    assert alice.post(path, json={"text": "fixed lesson"}).content == b"user audio"
    assert gateway.tts == 1


def test_shared_prewarm_default_and_legacy_service_paths(
    tmp_path: Path, monkeypatch: MonkeyPatch
) -> None:
    _, _, _, _, _, gateway = accounts(tmp_path)

    def clips(**kwargs: object) -> list[FixedSpeechClip]:
        return [FixedSpeechClip(text="fixed", voice="marin", speed=1.0, style="auto")]

    monkeypatch.setattr(tts_prewarm, "collect_fixed_speech_clips", clips)
    root = tmp_path / "tts_cache"
    assert tts_prewarm.prewarm_fixed_speech_cache(gateway=gateway, cache_root=root) == (1, 1)
    assert (root / "_shared" / f"{tts_cache_key('fixed')}.mp3").is_file()
    assert not (root / f"{tts_cache_key('fixed')}.mp3").exists()
    legacy = CachedTTSService(gateway, tmp_path / "legacy")
    assert tts_prewarm.prewarm_fixed_speech_cache(legacy) == (1, 1)
    assert (legacy.cache_dir / f"{tts_cache_key('fixed')}.mp3").is_file()
    with pytest.raises(ValueError, match="固定课程"):
        tts_prewarm.prewarm_fixed_speech_cache(
            gateway=gateway, cache_root=root, db_path=tmp_path / "api.db"
        )

"""Tests for Sprint 1 Phase 1 storybook partial_reason, learner history, and shared TTS cache."""

from __future__ import annotations

from datetime import date
from pathlib import Path

import pytest
from qinzi_hub.domain.models import (
    ChildProfile,
    IllustratedStorybook,
    IllustratedStoryPage,
    ParentReport,
)
from qinzi_hub.gateway.tts_cache import CachedTTSService, tts_cache_key
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.repository.storybook_store import StorybookRepository


def test_storybook_partial_reason_and_default_unlimited_child(tmp_path: Path) -> None:
    child = ChildProfile(
        id="ch_1", display_name="乐乐", age_years=5, mode="explorer", avatar_emoji="🌟"
    )
    assert child.daily_limit_seconds == 0

    db = tmp_path / "books.db"
    repo = SQLiteLearnerRepository(db)
    saved_child = repo.create_child("usr_1", display_name="乐乐", age_years=5, mode="explorer")
    assert saved_child.daily_limit_seconds == 0
    store = StorybookRepository(db)
    book = IllustratedStorybook(
        id="book_1",
        child_id=saved_child.id,
        title_en="Cat",
        title_zh="小猫",
        protagonist="cat",
        theme="friend",
        status="illustrating",
        pages=[
            IllustratedStoryPage(
                page_number=1, english_text="Hi cat", chinese_caption="你好小猫", image_url=None
            )
        ],
        created_at="2026-12-10T00:00:00Z",
    )
    assert book.partial_reason == ""
    store.save_book("usr_1", book)
    partial = store.finish_illustrating(
        "usr_1", saved_child.id, book.id, partial_reason="今日 AI 生图额度已达上限"
    )
    assert partial is not None and partial.status == "partial"
    assert partial.partial_reason == "今日 AI 生图额度已达上限"
    resumed = store.mark_illustrating("usr_1", saved_child.id, book.id)
    assert resumed is not None and resumed.status == "illustrating" and resumed.partial_reason == ""
    done, _ = store.set_page_image("usr_1", saved_child.id, book.id, 1, "/api/drawings/p1.webp")
    assert done.status == "ready" and done.partial_reason == ""


def test_session_history_14_days_reports_and_default_unlimited_child(tmp_path: Path) -> None:
    repo = SQLiteLearnerRepository(tmp_path / "history.db")
    child = repo.create_child("alice", display_name="姐姐", age_years=6, mode="explorer")
    timed = repo.create_child(
        "alice", display_name="弟弟", age_years=4, mode="director", daily_limit_seconds=1200
    )
    assert child.daily_limit_seconds == 0
    assert timed.daily_limit_seconds == 1200

    anchor = date(2026, 12, 10)
    repo.add_elapsed_seconds("alice", child.id, 300, on_date=date(2026, 12, 8))
    repo.increment_completed_missions("alice", child.id, on_date=date(2026, 12, 8))
    repo.add_elapsed_seconds("alice", child.id, 600, on_date=anchor)
    repo.grant_bonus_seconds("alice", child.id, pin="1234", bonus_seconds=300, on_date=anchor)

    history = repo.list_session_history("alice", child.id, days=14, end_date=anchor)
    assert len(history) == 14
    assert history[0].session_date == date(2026, 11, 27)
    assert history[-1].session_date == anchor
    assert history[-1].elapsed_seconds == 600
    assert history[-1].bonus_seconds == 300
    assert history[-3].session_date == date(2026, 12, 8)
    assert history[-3].completed_missions == 1
    assert history[0].elapsed_seconds == 0

    for d in ("2026-12-08", "2026-12-10", "2026-12-09"):
        repo.save_report(
            "alice",
            ParentReport(
                child_id=child.id,
                report_date=d,
                summary_headline=f"Report {d}",
                strengths=["棒"],
                focus_points=["复习"],
                dinner_table_prompts=["聊聊"],
            ),
        )
    reports = repo.list_reports("alice", child.id, limit=2)
    assert [r.report_date for r in reports] == ["2026-12-10", "2026-12-09"]

    with pytest.raises(KeyError):
        repo.list_session_history("bob", child.id, days=14, end_date=anchor)
    with pytest.raises(KeyError):
        repo.list_reports("bob", child.id, limit=14)
    with pytest.raises(ValueError):
        repo.list_session_history("alice", child.id, days=0)
    with pytest.raises(ValueError):
        repo.list_reports("alice", child.id, limit=0)


def test_cached_tts_service_shared_readonly_fallback_and_isolation(tmp_path: Path) -> None:
    class CountingGateway:
        def __init__(self) -> None:
            self.calls: list[str] = []

        def speak(self, text: str, *, voice: str = "marin", speed: float = 1.0, style: str = "auto"):
            self.calls.append(text)
            return f"fresh:{text}".encode()

    gw = CountingGateway()
    user_dir = tmp_path / "tts" / "usr_a"
    shared_dir = tmp_path / "tts" / "_shared"
    shared_dir.mkdir(parents=True)

    shared_key = tts_cache_key("Good morning", voice="marin", speed=1.0, style="auto")
    (shared_dir / f"{shared_key}.mp3").write_bytes(b"shared-audio-bytes")

    outside_secret = tmp_path / "secret.mp3"
    outside_secret.write_bytes(b"secret")
    escape_key = tts_cache_key("Escape attempt", voice="marin", speed=1.0, style="auto")
    (shared_dir / f"{escape_key}.mp3").symlink_to(outside_secret)

    svc = CachedTTSService(gateway=gw, cache_dir=user_dir, shared_cache_dir=shared_dir)

    res_shared = svc.speak_with_meta("Good morning")
    assert res_shared.audio == b"shared-audio-bytes"
    assert res_shared.from_cache is True
    assert res_shared.cache_source == "shared"
    assert gw.calls == []
    assert not (user_dir / f"{shared_key}.mp3").exists()

    (user_dir / f"{shared_key}.mp3").write_bytes(b"user-override-bytes")
    res_user = svc.speak_with_meta("Good morning")
    assert res_user.audio == b"user-override-bytes"
    assert res_user.from_cache is True
    assert res_user.cache_source == "user"
    assert gw.calls == []

    res_miss = svc.speak_with_meta("Private story sentence")
    assert res_miss.audio == b"fresh:Private story sentence"
    assert res_miss.from_cache is False
    assert res_miss.cache_source == "none"
    assert gw.calls == ["Private story sentence"]
    private_key = tts_cache_key("Private story sentence")
    assert (user_dir / f"{private_key}.mp3").is_file()
    assert not (shared_dir / f"{private_key}.mp3").exists()

    res_escape = svc.speak_with_meta("Escape attempt")
    assert res_escape.audio == b"fresh:Escape attempt"
    assert res_escape.from_cache is False


def test_tts_styles_and_non_expressive_fallback_never_cached(tmp_path: Path) -> None:
    from types import SimpleNamespace

    from qinzi_hub.gateway.env_slots import KeySlot
    from qinzi_hub.gateway.llm_gateway import OpenAIAdapter
    from qinzi_hub.gateway.tts_styles import TTS_STYLE_INSTRUCTIONS, resolve_tts_instructions

    assert resolve_tts_instructions("骰子点阵上正好有 6 个！", style="cheerful_tutor") == TTS_STYLE_INSTRUCTIONS["story_zh"]
    assert resolve_tts_instructions("Find: apple!", style="auto") == TTS_STYLE_INSTRUCTIONS["cheerful_tutor"]

    class DegradedGateway:
        def __init__(self) -> None:
            self.calls = 0

        def speak(self, text: str, *, voice: str = "marin", speed: float = 1.0, style: str = "auto"):
            return b"flat"

        def speak_detailed(self, text: str, *, voice: str = "marin", speed: float = 1.0, style: str = "auto"):
            self.calls += 1
            return (b"flat-audio", False)

    gw = DegradedGateway()
    svc = CachedTTSService(gateway=gw, cache_dir=tmp_path / "usr_flat")
    first = svc.speak_with_meta("Hello hero", style="theater_lively")
    assert first.audio == b"flat-audio"
    assert first.expressive is False
    assert not list((tmp_path / "usr_flat").glob("*.mp3"))
    svc.speak_with_meta("Hello hero", style="theater_lively")
    assert gw.calls == 2

    adapter = OpenAIAdapter(
        slots=[
            KeySlot(slot_label="slot-1", api_key="k0", base_url="https://slot0.test/v1"),
            KeySlot(slot_label="slot-2", api_key="k1", base_url="https://slot1.test/v1"),
        ]
    )
    attempts: list[tuple[str, str]] = []

    def fake_client(slot: KeySlot) -> object:
        def create(**kwargs: object) -> object:
            model = str(kwargs["model"])
            attempts.append((slot.slot_label, model))
            if slot.slot_label == "slot-1" and model.startswith("gpt-4o-mini-tts"):
                raise RuntimeError("transient slot-1 error")
            return SimpleNamespace(read=lambda: f"{slot.slot_label}:{model}".encode())

        return SimpleNamespace(audio=SimpleNamespace(speech=SimpleNamespace(create=create)))

    adapter._client_for = fake_client  # type: ignore[method-assign]
    detailed = adapter.speak_detailed("Hello!", voice="shimmer", style="theater_lively")
    assert detailed == (b"slot-2:gpt-4o-mini-tts-2025-12-15", True)
    assert attempts == [
        ("slot-1", "gpt-4o-mini-tts-2025-12-15"),
        ("slot-2", "gpt-4o-mini-tts-2025-12-15"),
    ]

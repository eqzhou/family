"""Regression tests for code-review hardening across storage, concurrency, API status, and agents."""

from __future__ import annotations

from pathlib import Path

from auth_test_support import TEST_USER_ID, authenticated_client
from auth_test_support import create_seeded_app as create_app
from auth_test_support import learner_repo as SQLiteLearnerRepository
from auth_test_support import storybook_repo as StorybookRepository
from early_learning.agents.storybook_script import ScriptPage, StoryScriptSchema
from early_learning.agents.storybook_studio import _render_pages_into_store
from early_learning.agents.tutor_agents import ParentCopilotAgent, PlannerAgent
from early_learning.orchestrator.printable_and_stickers import remove_owned_drawing_file
from early_learning.orchestrator.session import LearningSessionOrchestrator
from qinzi_hub.domain.models import (
    EarnedSticker,
    IllustratedStorybook,
    IllustratedStoryPage,
    LearningAttempt,
)
from qinzi_hub.gateway.image_studio import ImageRenderResult
from qinzi_hub.gateway.mock_gateway import DeterministicMockAdapter
from qinzi_hub.gateway.tts_cache import CachedTTSService


class _FailingImageGateway(DeterministicMockAdapter):
    """Mock gateway whose image rendering returns empty bytes to simulate upstream failure."""

    def render_drawing(
        self,
        safe_prompt: str,
        *,
        sketch_png_bytes: bytes | None = None,
        slot_offset: int = 0,
    ) -> ImageRenderResult:
        _ = (safe_prompt, sketch_png_bytes, slot_offset)
        return ImageRenderResult(image_bytes=None, error_detail="模拟上游生图超时")


def test_sqlite_daily_limit_zero_persists(tmp_path: Path) -> None:
    repo = SQLiteLearnerRepository(db_path=tmp_path / "test.db")
    updated = repo.update_child_preferences(TEST_USER_ID, "sister", daily_limit_seconds=0)
    assert updated.daily_limit_seconds == 0
    assert repo.get_child(TEST_USER_ID, "sister").daily_limit_seconds == 0


class _FakeAudioGateway(DeterministicMockAdapter):
    """Mock gateway returning deterministic MP3 bytes and counting upstream calls."""

    def __init__(self) -> None:
        super().__init__()
        self.speak_calls = 0

    def speak(self, text: str, *, voice: str = "coral", speed: float = 0.9) -> bytes | None:
        _ = (text, voice, speed)
        self.speak_calls += 1
        return b"ID3-mock-mp3-audio-bytes"


def test_tts_cache_atomic_write_leaves_no_temp_files(tmp_path: Path) -> None:
    cache_dir = tmp_path / "tts_cache"
    gw = _FakeAudioGateway()
    svc = CachedTTSService(gateway=gw, cache_dir=cache_dir)
    audio1 = svc.speak("hello duck", voice="coral", speed=0.9)
    audio2 = svc.speak("hello duck", voice="coral", speed=0.9)
    assert audio1 == b"ID3-mock-mp3-audio-bytes"
    assert audio2 == audio1
    assert gw.speak_calls == 1
    files = list(cache_dir.iterdir())
    assert len(files) == 1
    assert files[0].suffix == ".mp3"


def test_deleted_storybook_is_not_resurrected_by_background_worker(tmp_path: Path, monkeypatch) -> None:
    db_path = tmp_path / "family.db"
    drawings_dir = tmp_path / "drawings"
    from early_learning.agents import storybook_studio
    original_save = storybook_studio.save_user_drawing_file
    saved = []

    def observe_save(*args, **kwargs):
        path, url = original_save(*args, **kwargs)
        assert path.is_file() and path.parent == (drawings_dir / TEST_USER_ID).resolve()
        saved.append(path)
        return path, url

    monkeypatch.setattr(storybook_studio, "save_user_drawing_file", observe_save)

    store = StorybookRepository(db_path=db_path)

    book = IllustratedStorybook(
        id="book-race01",
        child_id="sister",
        title_en="Sunny Pond",
        title_zh="阳光池塘",
        protagonist="duck",
        theme="分享",
        status="illustrating",
        pages=[
            IllustratedStoryPage(
                page_number=i,
                english_text=f"Two yellow ducks swim {i}.",
                chinese_caption=f"两只小黄鸭游泳 {i}。",
                highlight_words=["duck"],
            )
            for i in (1, 2, 3)
        ],
        created_at="2026-12-09T10:00:00",
    )
    store.save_book(TEST_USER_ID, book)
    # User deletes the book before background rendering finishes
    store.delete_book(TEST_USER_ID, "sister", "book-race01")

    script = StoryScriptSchema(
        full_story_outline_zh="完整故事",
        split_reason_zh="测试三页",
        title_en="Sunny Pond",
        title_zh="阳光池塘",
        character_bible_en="two yellow ducklings",
        pages=[
            ScriptPage(
                english_text=f"Two yellow ducks swim {i}.",
                chinese_caption=f"两只小黄鸭游泳 {i}。",
                highlight_words=["duck"],
                scene_illustration_en=f"two yellow ducklings swimming in a sunny pond scene {i}",
            )
            for i in (1, 2, 3)
        ],
    )
    class RenderedImage(DeterministicMockAdapter):
        def render_drawing(self, *args, **kwargs):
            return ImageRenderResult(image_bytes=b"deterministic-image", ext="webp")

    _render_pages_into_store(
        book=book,
        script=script,
        setting="sunny pond",
        book_store=store,
        gateway=RenderedImage(),
        drawings_dir=drawings_dir,
        user_id=TEST_USER_ID,
    )
    assert store.get_book(TEST_USER_ID, "sister", "book-race01") is None
    assert len(saved) == 3
    assert not [p for p in (drawings_dir / TEST_USER_ID).rglob("*") if p.is_file()]


def test_unknown_child_endpoints_return_404_and_repaint_failure_returns_502(tmp_path: Path) -> None:
    app = create_app(
        db_path=tmp_path / "api.db",
        gateway=_FailingImageGateway(),
        access_passcode="",
    )
    client = authenticated_client(app)

    assert client.get("/api/math-labs/ghost/challenge?lab=flash").status_code == 404
    assert (
        client.post("/api/math-labs/ghost/record", json={"skill_id": "flash_subitize"}).status_code
        == 404
    )
    assert client.get("/api/printable/ghost").status_code == 404
    assert client.put("/api/parent/profile/ghost", json={"math_stage": "M1"}).status_code == 404
    assert (
        client.post(
            "/api/sessions/sess-1/heartbeat", json={"child_id": "ghost", "delta_seconds": 10}
        ).status_code
        == 404
    )
    assert (
        client.post("/api/parent/unlock", json={"child_id": "ghost", "pin": "1234"}).status_code
        == 404
    )
    assert client.post("/api/magic-canvas", json={"child_id": "ghost"}).status_code == 404

    # Seed a storybook directly, then verify repaint returns 502 on upstream image failure
    store = StorybookRepository(db_path=tmp_path / "api.db")
    store.save_book(
        TEST_USER_ID,
        IllustratedStorybook(
            id="book-fail01",
            child_id="sister",
            title_en="Test",
            title_zh="测试",
            protagonist="duck",
            theme="分享",
            status="partial",
            pages=[
                IllustratedStoryPage(
                    page_number=1,
                    english_text="Two ducks play.",
                    chinese_caption="两只鸭子玩。",
                )
            ],
            created_at="2026-12-09T10:00:00",
        ),
    )
    resp = client.post("/api/storybooks/sister/book-fail01/pages/1/repaint")
    assert resp.status_code == 502


def test_planner_ignores_standalone_lab_skills_and_report_matches_domain(tmp_path: Path) -> None:
    repo = SQLiteLearnerRepository(db_path=tmp_path / "planner.db")
    # Mark a standalone spatial skill as needs_review
    for _ in range(2):
        repo.record_attempt(
            TEST_USER_ID,
            LearningAttempt(
                child_id="sister",
                domain="math",
                skill_id="clock_time",
                correct=False,
                attempt_number=1,
            ),
        )
    planner = PlannerAgent()
    chosen = planner.select_today_math_skills(
        "M0", repo.list_mastery(TEST_USER_ID, "sister"), count=3
    )
    assert "clock_time" not in chosen

    # Pure math report must not fabricate red/apple English words
    copilot = ParentCopilotAgent(DeterministicMockAdapter())
    report = copilot.generate_report(
        child=repo.get_child(TEST_USER_ID, "sister"),
        practiced_skills=["count_1_5", "bonds_5"],
        struggled_skills=[],
        english_words=[],
    )
    assert all("red" not in s and "apple" not in s for s in report.strengths)


def test_session_eviction_word_boundary_and_safe_file_cleanup(tmp_path: Path) -> None:
    repo = SQLiteLearnerRepository(db_path=tmp_path / "sess.db")
    drawings_dir = tmp_path / "drawings"
    drawings_dir.mkdir()
    orch = LearningSessionOrchestrator(
        repo=repo, gateway=DeterministicMockAdapter(), drawings_dir=drawings_dir
    )

    for _ in range(70):
        orch.start_mission("sister", track="math", user_id=TEST_USER_ID)
    assert len(orch._sessions) <= 64

    # Word boundary: "bread" must NOT match target "red"
    eng_sess = orch.start_mission("sister", track="english", user_id=TEST_USER_ID)
    step0 = eng_sess.steps[0]
    assert step0.english_activity is not None
    target = step0.english_activity.answer_word_id
    wrapped_false = f"super{target}hero"
    wrong_res = orch.submit_step(
        eng_sess.session_id, step0.step_id, wrapped_false, 1, user_id=TEST_USER_ID
    )
    assert wrong_res.correct is False
    right_res = orch.submit_step(
        eng_sess.session_id, step0.step_id, f"I see {target}!", 2, user_id=TEST_USER_ID
    )
    assert right_res.correct is True

    # Safe file cleanup refuses path traversal outside drawings_dir
    outside_file = tmp_path / "secret.txt"
    outside_file.write_text("keep me", encoding="utf-8")
    remove_owned_drawing_file(drawings_dir, "/api/drawings/../secret.txt")
    assert outside_file.exists()

    owned_file = drawings_dir / "stk-abc123.webp"
    owned_file.write_bytes(b"webp")
    remove_owned_drawing_file(drawings_dir, "/api/drawings/stk-abc123.webp")
    assert not owned_file.exists()


def test_static_cache_control_headers_and_gzip(tmp_path: Path) -> None:
    dist_dir = tmp_path / "dist"
    (dist_dir / "assets").mkdir(parents=True)
    (dist_dir / "index.html").write_text("<html><body>hello</body></html>", encoding="utf-8")
    (dist_dir / "assets" / "app-abc123.js").write_text("console.log(1);" * 200, encoding="utf-8")

    app = create_app(
        db_path=tmp_path / "cache.db",
        gateway=DeterministicMockAdapter(),
        web_dist_dir=dist_dir,
        access_passcode="",
    )
    client = authenticated_client(app)

    r_html = client.get("/")
    assert r_html.status_code == 200
    assert r_html.headers.get("cache-control") == "no-store, no-cache, must-revalidate"
    assert r_html.headers.get("pragma") == "no-cache"
    assert r_html.headers.get("expires") == "0"

    r_head = client.head("/")
    assert r_head.status_code == 200
    assert r_head.headers.get("cache-control") == "no-store, no-cache, must-revalidate"
    assert r_head.headers.get("pragma") == "no-cache"

    r_index = client.get("/index.html")
    assert r_index.status_code == 200
    assert r_index.headers.get("cache-control") == "no-store, no-cache, must-revalidate"
    assert r_index.headers.get("pragma") == "no-cache"

    etag = r_html.headers.get("etag")
    assert etag
    r_304 = client.get("/", headers={"If-None-Match": etag})
    assert r_304.status_code == 304
    assert r_304.headers.get("cache-control") == "no-store, no-cache, must-revalidate"
    assert r_304.headers.get("pragma") == "no-cache"
    assert r_304.headers.get("expires") == "0"

    r_js = client.get("/assets/app-abc123.js", headers={"Accept-Encoding": "gzip"})
    assert r_js.status_code == 200
    assert r_js.headers.get("cache-control") == "public, max-age=31536000, immutable"
    assert r_js.headers.get("content-encoding") == "gzip"


def test_sticker_deletion_cleans_art_outside_gallery_window(tmp_path: Path) -> None:
    db = tmp_path / "gallery.db"
    repo = SQLiteLearnerRepository(db)
    for idx in range(31):
        repo.save_sticker(
            TEST_USER_ID,
            EarnedSticker(
                id=f"stk-{idx}",
                child_id="sister",
                english_phrase="a duck",
                icon_key="duck",
                color_hex="#ff0",
                created_at=f"2026-01-{idx + 1:02d}",
                image_url=f"/api/drawings/stk-{idx}.webp",
                sketch_url=f"/api/drawings/stk-{idx}-sketch.png",
            ),
        )
    client = authenticated_client(
        create_app(db_path=db, gateway=DeterministicMockAdapter(), access_passcode="")
    )
    files = [(tmp_path / "drawings" / name) for name in ("stk-0.webp", "stk-0-sketch.png")]
    for path in files:
        path.write_bytes(b"test drawing")
    assert "stk-0" not in {s.id for s in repo.list_stickers(TEST_USER_ID, "sister")}
    assert client.delete("/api/stickers/brother/stk-0").status_code == 404
    assert all(path.is_file() for path in files)
    assert client.delete("/api/stickers/sister/stk-0").is_success
    assert not any(path.exists() for path in files)
    assert client.delete("/api/stickers/sister/stk-0").status_code == 404

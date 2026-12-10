"""Regression tests for full-repo code audit fixes across gateway, API, engines, and orchestrator."""

from __future__ import annotations

from datetime import date
from pathlib import Path

import pytest
from auth_test_support import TEST_USER_ID, authenticated_client
from auth_test_support import create_seeded_app as create_app
from auth_test_support import learner_repo as SQLiteLearnerRepository
from auth_test_support import storybook_repo as StorybookRepository
from early_learning.agents.storybook_studio import repaint_storybook_page
from early_learning.agents.tutor_agents import EnglishBuddyAgent, ParentCopilotAgent, PlannerAgent
from early_learning.english_engine.phonics_data import build_contextual_listen_sentence
from early_learning.english_engine.roleplay_theater import SCENARIOS_BY_ID, _build_offline_recast
from early_learning.math_engine.generator import build_problem
from early_learning.orchestrator.printable_and_stickers import mint_magic_sticker
from early_learning.orchestrator.session import LearningSessionOrchestrator
from early_learning.orchestrator.track_builder import build_steps_for_track
from qinzi_hub.domain.models import (
    CostRecord,
    IllustratedStorybook,
    IllustratedStoryPage,
    ModelTier,
)
from qinzi_hub.gateway.image_studio import ImageRenderResult
from qinzi_hub.gateway.llm_gateway import OpenAIAdapter
from qinzi_hub.gateway.mock_gateway import DeterministicMockAdapter
from qinzi_hub.gateway.protocol import dedupe_models, parse_daily_budget, strip_json_fences


def test_gateway_protocol_helpers_and_daily_budget_rollover() -> None:
    assert parse_daily_budget("") == 0.0
    assert parse_daily_budget("   ") == 0.0
    assert parse_daily_budget("invalid") == 0.0
    assert parse_daily_budget("-5") == 0.0
    assert parse_daily_budget("inf") == 0.0
    assert parse_daily_budget("3.5") == 3.5

    assert strip_json_fences('```json\n{"a": 1}\n```') == '{"a": 1}'
    assert dedupe_models("gpt-5.4", "", "gpt-5.4", "gpt-5.4-mini") == ["gpt-5.4", "gpt-5.4-mini"]

    adapter = OpenAIAdapter(slots=[], daily_budget_usd=5.0)
    adapter._tracker = adapter._tracker.add(
        CostRecord(model="gpt-5.4-mini", input_tokens=1000, output_tokens=500, cost_usd=1.25)
    )
    assert adapter.get_budget_summary().call_count == 1
    assert adapter.get_budget_summary().total_cost_usd > 0
    # Simulate calendar day rollover
    adapter._tracker_date = date(2020, 1, 1)
    rolled = adapter.get_budget_summary()
    assert rolled.call_count == 0
    assert rolled.total_cost_usd == 0.0


def test_api_stage_validation_unknown_children_and_xff_rate_limit(tmp_path: Path) -> None:
    app = create_app(
        db_path=tmp_path / "audit.db",
        gateway=DeterministicMockAdapter(),
        access_passcode="secret123",
    )
    client = authenticated_client(app)

    # Spoofing the first IP in X-Forwarded-For must not bypass login rate-limiting
    for i in range(12):
        resp = client.post(
            "/api/auth/login",
            json={"username": f"unknown_{i}", "password": "wrong"},
            headers={"X-Forwarded-For": f"10.0.0.{i}, 203.0.113.9"},
        )
        assert resp.status_code == 401
    blocked = client.post(
        "/api/auth/login",
        json={"username": "unknown_final", "password": "wrong"},
        headers={"X-Forwarded-For": "10.0.0.99, 203.0.113.9"},
    )
    assert blocked.status_code == 429

    # Authenticate cleanly from another client IP
    ok = client.post(
        "/api/auth/login",
        json={"username": "test_parent", "password": "test-password-123"},
        headers={"X-Forwarded-For": "203.0.113.10"},
    )
    assert ok.status_code == 200

    # Invalid math_stage/english_stage rejected with 422; daily_limit_seconds=0 allowed
    assert client.put("/api/parent/profile/sister", json={"math_stage": "M99"}).status_code == 422
    assert (
        client.put("/api/parent/profile/sister", json={"english_stage": "BAD"}).status_code == 422
    )
    assert (
        client.put("/api/parent/profile/sister", json={"daily_limit_seconds": 0}).status_code == 200
    )

    # Unknown child_id returns 404 across stickers, vocab, and storybooks routes
    assert client.get("/api/stickers/ghost").status_code == 404
    assert client.get("/api/vocab/ghost").status_code == 404
    assert client.post("/api/vocab/ghost/practice", json={"word_id": "cat"}).status_code == 404
    assert client.get("/api/storybooks/ghost").status_code == 404


class _DeletingRepaintGateway(DeterministicMockAdapter):
    """Deletes the book mid-repaint to test repaint_storybook_page race protection."""

    def __init__(self, store: StorybookRepository, delete_on_call: bool = True) -> None:
        super().__init__()
        self._store = store
        self._delete_on_call = delete_on_call

    def render_drawing(
        self,
        safe_prompt: str,
        *,
        sketch_png_bytes: bytes | None = None,
        slot_offset: int = 0,
    ) -> ImageRenderResult:
        _ = (safe_prompt, sketch_png_bytes, slot_offset)
        if self._delete_on_call:
            self._store.delete_book(TEST_USER_ID, "sister", "book-delrace")
        else:
            # Simulate background worker finishing page 2 while page 1 is repainting
            book = self._store.get_book(TEST_USER_ID, "sister", "book-mergerace")
            if book is not None:
                book.pages[1].image_url = "/api/drawings/concurrent-p2.webp"
                self._store.save_book(TEST_USER_ID, book)
        return ImageRenderResult(image_bytes=b"WEBP-fake-bytes", error_detail=None)


def test_repaint_does_not_resurrect_deleted_book_and_merges_concurrent_pages(
    tmp_path: Path, monkeypatch,
) -> None:
    store = StorybookRepository(db_path=tmp_path / "books.db")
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


    def _seed(book_id: str) -> None:
        store.save_book(
            TEST_USER_ID,
            IllustratedStorybook(
                id=book_id,
                child_id="sister",
                title_en="Pond",
                title_zh="池塘",
                protagonist="duck",
                theme="分享",
                status="illustrating",
                pages=[
                    IllustratedStoryPage(
                        page_number=1, english_text="One.", chinese_caption="一。"
                    ),
                    IllustratedStoryPage(
                        page_number=2, english_text="Two.", chinese_caption="二。"
                    ),
                ],
                created_at="2026-12-09T10:00:00",
            ),
        )

    _seed("book-delrace")
    with pytest.raises(KeyError):
        repaint_storybook_page(
            book_store=store,
            gateway=_DeletingRepaintGateway(store, delete_on_call=True),
            child_id="sister",
            book_id="book-delrace",
            page_number=1,
            drawings_dir=drawings_dir,
            user_id=TEST_USER_ID,
        )
    assert store.get_book(TEST_USER_ID, "sister", "book-delrace") is None
    assert saved
    assert not [p for p in (drawings_dir / TEST_USER_ID).rglob("*") if p.is_file()]

    _seed("book-mergerace")
    updated = repaint_storybook_page(
        book_store=store,
        gateway=_DeletingRepaintGateway(store, delete_on_call=False),
        child_id="sister",
        book_id="book-mergerace",
        page_number=1,
        drawings_dir=drawings_dir,
        user_id=TEST_USER_ID,
    )
    assert updated.pages[0].image_url is not None
    assert updated.pages[1].image_url == "/api/drawings/concurrent-p2.webp"
    assert updated.status == "ready"


class _CustomStoryGateway(DeterministicMockAdapter):
    """Returns custom story pages to ensure track_builder syncs spoken_english/answer_word_id."""

    def complete_structured(
        self, *, tier: ModelTier, system_prompt: str, user_prompt: str, response_model
    ):  # type: ignore[override]
        _ = (tier, system_prompt, user_prompt)
        if response_model.__name__ == "_MicroStorySchema":
            return response_model(
                pages=[
                    {
                        "english_text": "Hello brave frog!",
                        "highlight_word": "frog",
                        "icon_key": "frog",
                    },
                    {
                        "english_text": "Look at the duck!",
                        "highlight_word": "duck",
                        "icon_key": "duck",
                    },
                    {
                        "english_text": "Jump in the sun!",
                        "highlight_word": "sun",
                        "icon_key": "sun",
                    },
                    {
                        "english_text": "Goodnight happy frog!",
                        "highlight_word": "frog",
                        "icon_key": "frog",
                    },
                ]
            )
        return None


def test_session_idempotent_completion_brother_reports_and_story_sync(tmp_path: Path) -> None:
    repo = SQLiteLearnerRepository(db_path=tmp_path / "sess.db")
    orch = LearningSessionOrchestrator(
        repo=repo, gateway=DeterministicMockAdapter(), drawings_dir=tmp_path / "drawings"
    )

    # Track builder syncs custom micro-story fields
    steps, _ = build_steps_for_track(
        child=repo.get_child(TEST_USER_ID, "sister"),
        track="storybook",
        mastery=[],
        planner=PlannerAgent(),
        english_buddy=EnglishBuddyAgent(_CustomStoryGateway()),
    )
    assert steps[0].english_activity is not None
    assert steps[0].english_activity.spoken_english.startswith("Hello brave frog!")
    assert steps[0].english_activity.answer_word_id == "frog"

    # Brother math mission populates practiced_skills & double-submit does not double-count missions
    math_sess = orch.start_mission("brother", track="math", user_id=TEST_USER_ID)
    last_res = None
    for st in math_sess.steps:
        last_res = orch.submit_step(
            math_sess.session_id, st.step_id, "done", 1, user_id=TEST_USER_ID
        )
    assert last_res is not None and last_res.session_completed is True
    assert last_res.parent_report is not None
    assert "数学思维专训" in last_res.parent_report.summary_headline
    assert any("顺利体验了数学" in s for s in last_res.parent_report.strengths)
    count_after_first = repo.get_session_stats(TEST_USER_ID, "brother").completed_missions
    assert count_after_first == 1

    # Re-submitting final step must be idempotent
    repeat = orch.submit_step(
        math_sess.session_id, math_sess.steps[-1].step_id, "done", 1, user_id=TEST_USER_ID
    )
    assert repeat.session_completed is True
    assert repo.get_session_stats(TEST_USER_ID, "brother").completed_missions == count_after_first

    # Brother English living-room report translates raw living_room_en_* IDs into Chinese titles
    copilot = ParentCopilotAgent(DeterministicMockAdapter())
    en_report = copilot.generate_report(
        child=repo.get_child(TEST_USER_ID, "brother"),
        practiced_skills=[],
        struggled_skills=[],
        english_words=["living_room_en_wakeup", "living_room_en_frog"],
    )
    joined_strengths = " ".join(en_report.strengths)
    joined_dinner = " ".join(en_report.dinner_table_prompts)
    assert "living_room_en_" not in joined_strengths
    assert "living_room_en_" not in joined_dinner
    assert "早安伸懒腰" in joined_strengths
    assert "绿青蛙跳跳操" in joined_strengths


def test_english_grammar_recast_math_copy_and_sticker_pluralization(tmp_path: Path) -> None:
    # Non-edible objects never get "yummy", articles & verb agreement are accurate
    assert "yummy" not in build_contextual_listen_sentence("bus", "food", 0).lower()
    assert "an apple" in build_contextual_listen_sentence("apple", "food", 0)
    assert "some milk" in build_contextual_listen_sentence("milk", "food", 0)
    assert "Where is your nose?" in build_contextual_listen_sentence("nose", "body_family", 1)
    assert "Where are your hands?" in build_contextual_listen_sentence("hands", "body_family", 1)

    # Offline recast avoids double "please" and keeps clean punctuation
    recast = _build_offline_recast(SCENARIOS_BY_ID["fruit_shop"], "A red apple, please!")
    assert recast.recast_sentence_en == "I want a red apple, please!"
    assert "please, please" not in recast.reply_en.lower()

    # Math copy never says non-edible icons were eaten; pattern hint uses Chinese noun
    checked_subtraction = False
    for seed in range(40):
        prob = build_problem(skill_id="add_sub_10", difficulty=2, seed=seed)
        if prob.visual_spec.kind == "number_bond" and prob.visual_spec.icon_key in {
            "car",
            "rabbit",
            "dino",
            "star",
            "frog",
            "duck",
        }:
            checked_subtraction = True
            assert "吃掉了" not in prob.prompt_zh
    assert checked_subtraction
    pat = build_problem(skill_id="pattern_ab", difficulty=1, seed=7)
    joined_hints = " ".join(pat.socratic_hints)
    assert all(
        raw not in joined_hints for raw in ("apple", "duck", "car", "star", "banana", "frog")
    )

    # Magic sticker pluralizes consonant + y correctly
    repo = SQLiteLearnerRepository(db_path=tmp_path / "stk.db")
    sticker = mint_magic_sticker(
        repo=repo,
        gateway=DeterministicMockAdapter(),
        drawings_dir=tmp_path / "drawings",
        child_id="sister",
        number_word="two",
        color_word="red",
        noun_word="strawberry",
        prep_phrase="in a garden",
        user_id=TEST_USER_ID,
    )
    assert sticker.english_phrase.startswith("two red strawberries")

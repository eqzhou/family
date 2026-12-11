from pathlib import Path
from typing import TypeVar

from auth_test_support import authenticated_client
from auth_test_support import create_seeded_app as create_app
from fastapi.testclient import TestClient
from pydantic import BaseModel
from qinzi_hub.domain.models import BudgetSummary, ModelTier

TModel = TypeVar("TModel", bound=BaseModel)


class SpoilerTryingGateway:
    """Fake LLM gateway that deliberately tries to leak math answers to test safety guardrails."""

    def complete_structured(
        self,
        *,
        tier: ModelTier,
        system_prompt: str,
        user_prompt: str,
        response_model: type[TModel],
    ) -> TModel | None:
        fields = set(response_model.model_fields.keys())
        if "hint_zh" in fields:
            # Deliberately try to leak numbers 1..20 so guardrail must block the exact answer!
            return response_model.model_validate(
                {
                    "hint_zh": "偷偷告诉你，答案就是 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 左边 右边 strawberry apple star rabbit dino car frog duck"
                }
            )
        return None

    def speak(self, text: str, *, voice: str = "coral", speed: float = 0.9) -> bytes | None:
        return None

    def transcribe(
        self, audio_bytes: bytes, *, filename: str = "speech.webm", language: str | None = None
    ) -> str | None:
        return "two yellow ducks"

    def generate_sticker_data_url(self, safe_prompt: str) -> str | None:
        return None

    def get_budget_summary(self) -> BudgetSummary:
        return BudgetSummary(
            configured_slots=[],
            total_cost_usd=0.02,
            budget_limit_usd=1.50,
            over_budget=False,
            call_count=1,
            ai_live=True,
        )


def test_full_sister_explorer_and_brother_director_api_flows(tmp_path: Path) -> None:
    dist_dir = tmp_path / "dist"
    dist_dir.mkdir()
    (dist_dir / "index.html").write_text("<!doctype html><title>一起玩</title>", encoding="utf-8")
    app = create_app(
        db_path=tmp_path / "test_app.db",
        gateway=SpoilerTryingGateway(),
        web_dist_dir=dist_dir,
    )
    client = authenticated_client(app)

    boot = client.get("/api/bootstrap").json()
    assert len(boot["children"]) == 2
    assert boot["time_gates"]["sister"]["locked"] is False

    # Start Sister Explorer mission (5 structured steps)
    start_res = client.post("/api/sessions/start", json={"child_id": "sister"})
    assert start_res.status_code == 200
    session = start_res.json()
    assert session["mode"] == "explorer"
    assert len(session["steps"]) == 5

    # Step 0 is math: test wrong attempt 1 -> guardrail MUST strip leaked answer!
    step0 = session["steps"][0]
    expected_ans = step0["math_problem"]["expected_answer"]
    wrong_ans = "99" if expected_ans != "99" else "0"

    wrong_submit = client.post(
        f"/api/sessions/{session['session_id']}/submit",
        json={"step_id": step0["step_id"], "answer": wrong_ans, "attempt_number": 1},
    ).json()
    assert wrong_submit["correct"] is False
    assert f" {expected_ans} " not in f" {wrong_submit['coach_feedback_zh']} "

    # Now complete all 5 steps cleanly
    for step in session["steps"]:
        kind = step["kind"]
        if kind == "math":
            ans = step["math_problem"]["expected_answer"]
        elif kind == "buggy_robot":
            ans = str(step["buggy_robot"]["buggy_step_index"])
        elif kind == "english":
            ans = step["english_activity"]["answer_word_id"]
        else:
            ans = "done"

        ok_res = client.post(
            f"/api/sessions/{session['session_id']}/submit",
            json={"step_id": step["step_id"], "answer": ans, "attempt_number": 1},
        )
        assert ok_res.status_code == 200
        assert ok_res.json()["correct"] is True

    # Verify Parent Dashboard now has Sister's battle report
    dash = client.get("/api/parent/dashboard").json()
    assert dash["reports"]["sister"] is not None
    assert len(dash["reports"]["sister"]["dinner_table_prompts"]) >= 2

    # Explicitly select unrestricted play before checking high elapsed time.
    assert (
        client.put("/api/parent/profile/sister", json={"daily_limit_seconds": 0}).status_code == 200
    )
    hb = client.post(
        f"/api/sessions/{session['session_id']}/heartbeat",
        json={"child_id": "sister", "delta_seconds": 910},
    ).json()
    assert hb["time_gate"]["locked"] is False

    unrestricted_start = client.post("/api/sessions/start", json={"child_id": "sister"})
    assert unrestricted_start.status_code == 200

    # Start Brother 3.5yo zero-screen Director mission
    bro_session = client.post("/api/sessions/start", json={"child_id": "brother"}).json()
    assert bro_session["mode"] == "director"
    assert len(bro_session["steps"]) == 3
    for bstep in bro_session["steps"]:
        res = client.post(
            f"/api/sessions/{bro_session['session_id']}/submit",
            json={"step_id": bstep["step_id"], "answer": "done", "attempt_number": 1},
        )
        assert res.status_code == 200

    # Test Magic Canvas English Sticker creation
    sticker_res = client.post(
        "/api/magic-canvas",
        json={
            "child_id": "sister",
            "number_word": "two",
            "color_word": "yellow",
            "noun_word": "duck",
        },
    )
    assert sticker_res.status_code == 200
    assert sticker_res.json()["english_phrase"] == "two yellow ducks"

    # Test Printable A4 Worksheet endpoint
    printable = client.get("/api/printable/sister")
    assert printable.status_code == 200
    assert len(printable.json()["math_items"]) >= 3
    assert len(printable.json()["english_items"]) >= 3

    # Verify built SPA root HTML is served cleanly when web/dist exists
    spa_res = client.get("/")
    assert spa_res.status_code == 200
    assert "一起玩" in spa_res.text


def test_public_family_access_gate_blocks_bots_and_sets_cookie(tmp_path: Path) -> None:
    app = create_app(
        db_path=tmp_path / "gated.db",
        gateway=SpoilerTryingGateway(),
        access_passcode="family2026",
    )
    client = TestClient(app, headers={"X-Requested-With": "fetch", "Origin": "http://testserver"})

    assert client.get("/api/health").status_code == 200
    status = client.get("/api/auth/status").json()
    assert status == {
        "required": True,
        "authenticated": False,
        "hasUsers": True,
        "inviteRequired": True,
        "bootstrapBlocked": False,
        "user": None,
    }

    # Protected endpoints must reject unauthenticated callers before touching OpenAI
    assert client.get("/api/bootstrap").status_code == 401
    assert client.post("/api/speech/tts", json={"text": "hello"}).status_code == 401

    # Wrong password rejected
    assert (
        client.post(
            "/api/auth/login", json={"username": "test_parent", "password": "wrong"}
        ).status_code
        == 401
    )

    # Right password grants persistent cookie
    login_ok = client.post(
        "/api/auth/login", json={"username": "test_parent", "password": "test-password-123"}
    )
    assert login_ok.status_code == 200
    assert "family_session" in client.cookies

    assert client.get("/api/bootstrap").status_code == 200


def test_separated_math_english_storybook_tracks_and_drawing_gallery(tmp_path: Path) -> None:
    app = create_app(db_path=tmp_path / "tracks.db", gateway=SpoilerTryingGateway())
    client = authenticated_client(app)

    # 1. Sister Math-only track: pure math + buggy robot, zero English steps mixed in!
    math_sess = client.post(
        "/api/sessions/start", json={"child_id": "sister", "track": "math"}
    ).json()
    assert math_sess["track"] == "math"
    assert all(s["kind"] in ("math", "buggy_robot") for s in math_sess["steps"])

    # 2. Sister English-only track: pure English listen/phonics, zero math steps mixed in!
    eng_sess = client.post(
        "/api/sessions/start", json={"child_id": "sister", "track": "english"}
    ).json()
    assert eng_sess["track"] == "english"
    assert len(eng_sess["steps"]) == 4
    assert all(s["kind"] == "english" for s in eng_sess["steps"])

    # 3. Direct Storybook studio track: opens 4-page micro story immediately!
    story_sess = client.post(
        "/api/sessions/start", json={"child_id": "sister", "track": "storybook"}
    ).json()
    assert len(story_sess["steps"]) == 1
    assert story_sess["steps"][0]["english_activity"]["kind"] == "micro_story"
    assert len(story_sess["steps"][0]["english_activity"]["story_pages"]) == 4

    # 4. Brother Math-only vs English-only director tracks
    bro_math = client.post(
        "/api/sessions/start", json={"child_id": "brother", "track": "math"}
    ).json()
    assert all(s["director_card"]["domain"] == "math" for s in bro_math["steps"])

    bro_eng = client.post(
        "/api/sessions/start", json={"child_id": "brother", "track": "english"}
    ).json()
    assert all(s["director_card"]["domain"] == "english" for s in bro_eng["steps"])

    # 5. Magic Drawing gallery endpoint
    client.post(
        "/api/magic-canvas",
        json={
            "child_id": "sister",
            "number_word": "three",
            "color_word": "pink",
            "noun_word": "rabbit",
            "prep_phrase": "in a garden",
        },
    )
    gallery = client.get("/api/stickers/sister").json()
    assert len(gallery) == 1
    assert gallery[0]["english_phrase"] == "three pink rabbits in a garden"

    # 6. Dynamic-page Illustrated Storybook generation & bookshelf persistence
    book_res = client.post(
        "/api/storybooks/generate",
        json={
            "child_id": "sister",
            "protagonist": "two yellow ducklings",
            "setting": "by a sunny pond",
            "theme": "姐弟手拉手寻宝",
            "wait_for_images": True,
        },
    )
    assert book_res.status_code == 200
    book = book_res.json()
    assert 3 <= len(book["pages"]) <= 10
    assert len(book["pages"]) == 6  # adventure arc dynamically expands beyond 4 pages!
    assert book["split_reason_zh"] != ""
    detail = client.get(f"/api/storybooks/sister/{book['id']}").json()
    assert detail["status"] in ("ready", "partial")

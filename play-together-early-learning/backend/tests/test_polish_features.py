import base64
from pathlib import Path
from typing import TypeVar

from auth_test_support import authenticated_client
from auth_test_support import create_seeded_app as create_app
from pydantic import BaseModel
from qinzi_hub.domain.models import BudgetSummary, ModelTier
from qinzi_hub.gateway.tts_cache import CachedTTSService

TModel = TypeVar("TModel", bound=BaseModel)

# Valid 1x1 WebP binary so disk persistence in drawings_dir writes real image bytes
TINY_WEBP_B64 = base64.b64encode(
    b"RIFF\x1a\x00\x00\x00WEBPVP8L\r\x00\x00\x00/\x00\x00\x00\x10\x07\x10\x11\x11\x88\x88\xfe\x07\x00"
).decode()


class CountingTTSGateway:
    """Stub gateway counting TTS & image calls to verify caching and page repainting."""

    def __init__(self) -> None:
        self.tts_calls = 0
        self.image_calls = 0

    def complete_structured(
        self,
        *,
        tier: ModelTier,
        system_prompt: str,
        user_prompt: str,
        response_model: type[TModel],
    ) -> TModel | None:
        return None

    def speak(self, text: str, *, voice: str = "coral", speed: float = 0.9) -> bytes | None:
        self.tts_calls += 1
        return f"FAKE_MP3::{voice}::{speed}::{text}".encode()

    def transcribe(
        self, audio_bytes: bytes, *, filename: str = "speech.webm", language: str | None = None
    ) -> str | None:
        return "apple"

    def generate_sticker_data_url(self, safe_prompt: str, *, slot_offset: int = 0) -> str | None:
        _ = (safe_prompt, slot_offset)
        self.image_calls += 1
        return f"data:image/webp;base64,{TINY_WEBP_B64}"

    def get_budget_summary(self) -> BudgetSummary:
        return BudgetSummary(
            configured_slots=[],
            total_cost_usd=0.01,
            budget_limit_usd=3.50,
            over_budget=False,
            call_count=self.tts_calls + self.image_calls,
            ai_live=True,
        )


def test_disk_tts_cache_deduplicates_repeated_phrases(tmp_path: Path) -> None:
    gw = CountingTTSGateway()
    cache = CachedTTSService(gateway=gw, cache_dir=tmp_path / "tts_cache")

    first = cache.speak("Look! A red apple.", voice="coral", speed=0.9)
    second = cache.speak("Look! A red apple.", voice="coral", speed=0.9)
    assert first is not None
    assert first == second
    assert gw.tts_calls == 1  # Second call hit SHA-256 disk cache!


def test_vocab_dictionary_storybook_repaint_and_profile_settings(tmp_path: Path) -> None:
    gw = CountingTTSGateway()
    app = create_app(db_path=tmp_path / "polish.db", gateway=gw)
    client = authenticated_client(app)

    # 1. robots.txt protects family hub from search indexing
    robots = client.get("/robots.txt")
    assert robots.status_code == 200
    assert "Disallow: /" in robots.text

    # 2. HTTP /api/speech/tts uses disk cache across requests
    r1 = client.post("/api/speech/tts", json={"text": "apple", "voice": "coral", "speed": 0.9})
    r2 = client.post("/api/speech/tts", json={"text": "apple", "voice": "coral", "speed": 0.9})
    assert r1.status_code == 200
    assert r1.content == r2.content
    assert gw.tts_calls == 1

    # 3. Listening records exposure independently of assessed mastery
    vocab_res = client.get("/api/vocab/sister")
    assert vocab_res.status_code == 200
    words = vocab_res.json()["words"]
    assert len(words) >= 100

    for _ in range(3):
        prac = client.post("/api/vocab/sister/practice", json={"word_id": "apple"})
        assert prac.status_code == 200

    vocab_after = client.get("/api/vocab/sister").json()["words"]
    apple_item = next(x for x in vocab_after if x["id"] == "apple")
    assert apple_item["practiced_count"] == 3
    assert apple_item["mastery_level"] == 0

    # 4. Single-page storybook repaint endpoint writes new WebP file and updates page URL
    book = client.post(
        "/api/storybooks/generate",
        json={
            "child_id": "sister",
            "protagonist": "a cute pink-eared rabbit",
            "setting": "in a cozy woodland treehouse",
            "theme": "快乐分享好东西",
            "wait_for_images": True,
        },
    ).json()
    old_url = book["pages"][0]["image_url"]
    before_calls = gw.image_calls
    repaint_res = client.post(f"/api/storybooks/sister/{book['id']}/pages/1/repaint")
    assert repaint_res.status_code == 200
    assert gw.image_calls == before_calls + 1
    new_url = repaint_res.json()["pages"][0]["image_url"]
    assert new_url is not None and new_url.startswith("/api/drawings/")
    assert new_url != old_url

    # 5. Parent Console profile PUT for daily_limit_seconds and interests
    put_res = client.put(
        "/api/parent/profile/sister",
        json={"daily_limit_seconds": 1200, "interests": ["小兔子", "彩虹", "画画"]},
    )
    assert put_res.status_code == 200
    updated = put_res.json()
    assert updated["daily_limit_seconds"] == 1200
    assert "画画" in updated["interests"]

    # 6. All 5 Number Sense Lab challenge & mastery recording endpoints
    for lab_key in ("flash", "number_line", "plate_split", "compare_diff", "mini_shop"):
        for diff in (1, 2):
            chal = client.get(f"/api/math-labs/sister/challenge?lab={lab_key}&difficulty={diff}")
            assert chal.status_code == 200
            prob = chal.json()
            assert prob["expected_answer"] != ""
            assert prob["visual_spec"]["kind"] in {
                "flash_dots",
                "number_line",
                "plate_split",
                "compare_diff",
                "mini_shop",
            }
            rec = client.post(
                "/api/math-labs/sister/record",
                json={"skill_id": prob["skill_id"], "correct": True, "detail_note": lab_key},
            )
            assert rec.status_code == 200
            assert rec.json()["mastery"]["total_attempts"] >= 1

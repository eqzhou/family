"""End-to-end account, CSRF, tenant isolation and daily AI quota HTTP regressions."""

import secrets

from early_learning.api.app import create_app
from fastapi.testclient import TestClient
from qinzi_hub.domain.models import BudgetSummary, MaskedSlotSummary
from qinzi_hub.gateway.env_slots import AuthRuntimeConfig
from qinzi_hub.gateway.image_studio import ImageRenderResult
from qinzi_hub.gateway.mock_gateway import DeterministicMockAdapter

CSRF = {"X-Requested-With": "fetch", "Origin": "http://testserver"}
TEST_PASSPHRASE = secrets.token_urlsafe(24)


class LiveMock(DeterministicMockAdapter):
    def __init__(self):
        self.images = self.tts = self.stt = self.llm = 0

    def render_drawing(self, safe_prompt, *, sketch_png_bytes=None, slot_offset=0):
        self.images += 1
        return ImageRenderResult(image_bytes=b"image", ext="webp", model_used="test")

    def speak(self, text, *, voice="marin", speed=1.0, style="auto"):
        self.tts += 1
        return b"audio"

    def transcribe(self, audio_bytes, *, filename="speech.webm", language=None):
        self.stt += 1
        return "hello"

    def complete_structured(self, **kwargs):
        self.llm += 1
        return None

    def get_budget_summary(self):
        return BudgetSummary(
            configured_slots=[
                MaskedSlotSummary(
                    slot_label="slot-1",
                    masked_key="***",
                    base_url="https://example.com",
                    active=True,
                )
            ],
            total_cost_usd=25,
            budget_limit_usd=100,
            call_count=999,
            ai_live=True,
            over_budget=False,
        )


def register(client, name, invite="", status=201):
    response = client.post(
        "/api/auth/register", json={"username": name, "password": TEST_PASSPHRASE, "invite_code": invite}
    )
    assert response.status_code == status, response.text
    return response.json()


def accounts(tmp_path, config=None):
    db = tmp_path / "api.db"
    gateway = LiveMock()
    app = create_app(db_path=db, gateway=gateway, auth_config=config or AuthRuntimeConfig())
    alice = TestClient(app, headers=CSRF)
    admin = register(alice, "alice")["user"]
    invite = alice.post("/api/admin/invites", json={"code": "JOIN-FAMILY", "max_uses": 10}).json()[
        "invite"
    ]
    bob = TestClient(app, headers=CSRF)
    member = register(bob, "bob", invite["code"])["user"]
    return app, alice, bob, admin, member, gateway


def add_child(client):
    response = client.post(
        "/api/parent/children", json={"display_name": "朵朵", "age_years": 5.5, "mode": "explorer"}
    )
    assert response.status_code == 201, response.text
    return response.json()["id"]

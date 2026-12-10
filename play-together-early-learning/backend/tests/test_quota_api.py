"""End-to-end account, CSRF, tenant isolation and daily AI quota HTTP regressions."""

from auth_api_support import CSRF, LiveMock, accounts, add_child, register
from fastapi.testclient import TestClient
from qinzi_hub.gateway.env_slots import AuthRuntimeConfig
from qinzi_hub.gateway.image_studio import ImageRenderResult
from qinzi_hub.repository.storybook_store import StorybookRepository


def test_empty_profiles_no_pin_member_budget_and_invite_lifecycle(tmp_path):
    app, alice, bob, admin, member, gateway = accounts(tmp_path)
    for client in (alice, bob):
        boot = client.get("/api/bootstrap")
        assert boot.status_code == 200 and boot.headers["Cache-Control"] == "private, no-store"
        assert boot.json()["children"] == [] and boot.json()["time_gates"] == {}
        dashboard = client.get("/api/parent/dashboard").json()
        assert all(
            dashboard[key] == {}
            for key in ("time_gates", "mastery_by_child", "reports", "stickers_by_child")
        )
    budget = bob.get("/api/bootstrap").json()["budget"]
    assert (
        budget["configured_slots"] == []
        and budget["total_cost_usd"] == 0
        and budget["call_count"] == 0
    )
    assert alice.get("/api/bootstrap").json()["budget"]["call_count"] == 999
    assert bob.get("/api/admin/invites").status_code == 403
    assert bob.post("/api/admin/invites", json={}).status_code == 403
    invite = alice.post("/api/admin/invites", json={"code": "ONLY-ONCE"}).json()["invite"]
    assert alice.post("/api/admin/invites", json={"code": "only-once"}).status_code == 409
    assert bob.delete(f"/api/admin/invites/{invite['id']}").status_code == 403
    charlie = TestClient(app, headers=CSRF)
    register(charlie, "charlie", "only-once")
    register(TestClient(app, headers=CSRF), "david", "ONLY-ONCE", 403)
    invite2 = alice.post("/api/admin/invites", json={"expires_in_days": 1}).json()["invite"]
    assert alice.delete(f"/api/admin/invites/{invite2['id']}").status_code == 200
    assert alice.delete(f"/api/admin/invites/{invite2['id']}").status_code == 200
    register(TestClient(app, headers=CSRF), "eric", invite2["code"], 403)
    child = add_child(bob)
    update = bob.put(
        f"/api/parent/profile/{child}",
        json={
            "display_name": "朵朵姐姐",
            "age_years": 6,
            "avatar_emoji": "🦋",
            "interests": ["恐龙"],
            "daily_limit_seconds": 0,
        },
    )
    assert update.status_code == 200 and update.json()["age_years"] == 6
    assert bob.get(f"/api/printable/{child}").status_code == 200
    assert bob.post("/api/parent/unlock", json={"child_id": child, "pin": "1234"}).json()[
        "unlocked"
    ]
    for body in (
        {"display_name": "  "},
        {"age_years": 0},
        {"interests": ["x" * 21]},
        {"math_stage": "M9"},
        {"display_name": None},
    ):
        assert bob.put(f"/api/parent/profile/{child}", json=body).status_code == 422
    assert admin["id"] != member["id"]

def test_daily_image_call_and_tts_cache_quota(tmp_path):
    config = AuthRuntimeConfig(user_daily_ai_call_limit=3, user_daily_image_limit=1)
    app, alice, bob, admin, member, gateway = accounts(tmp_path, config)
    child = add_child(alice)
    assert alice.post("/api/magic-canvas", json={"child_id": child}).status_code == 200
    response = alice.post("/api/magic-canvas", json={"child_id": child})
    assert response.status_code == 429 and response.json()["code"] == "daily_image_limit_exceeded"
    assert int(response.headers["Retry-After"]) == response.json()["retry_after_seconds"] > 0
    assert gateway.images == 1
    for _ in range(3):
        assert alice.post("/api/speech/tts", json={"text": "hello"}).content == b"audio"
    assert gateway.tts == 1
    assert (
        alice.post(
            "/api/speech/stt", files={"audio": ("test.webm", b"audio", "audio/webm")}
        ).status_code
        == 200
    )
    quota = alice.get("/api/auth/me").json()["quota"]
    assert (quota["ai_calls"], quota["image_calls"], quota["tts_calls"], quota["stt_calls"]) == (
        3,
        1,
        1,
        1,
    )
    assert quota["estimated_cost_usd"] == 0.03
    assert alice.post("/api/speech/tts", json={"text": "hello"}).status_code == 200
    for path, kwargs in [
        ("/api/speech/tts", {"json": {"text": "new"}}),
        ("/api/speech/stt", {"files": {"audio": ("test.webm", b"audio", "audio/webm")}}),
        ("/api/storybooks/generate", {"json": {"child_id": child, "custom_idea": "小熊散步"}}),
    ]:
        assert alice.post(path, **kwargs).status_code == 429
    scenario = alice.get("/api/english/roleplay/scenarios").json()["scenarios"][0]["id"]
    assert (
        alice.post(
            f"/api/english/{child}/roleplay/reply",
            json={"scenario_id": scenario, "child_utterance": "hello"},
        ).status_code
        == 429
    )
    assert gateway.stt == 1 and gateway.tts == 1 and gateway.llm == 0
    assert bob.get("/api/auth/me").json()["quota"]["ai_calls"] == 0
    assert bob.post("/api/speech/tts", json={"text": "hello"}).status_code == 200
    assert gateway.tts == 2
    assert bob.get("/api/bootstrap").json()["budget"]["call_count"] == 1

def test_storybook_parallel_pages_cannot_exceed_quota_and_repaint_is_guarded(tmp_path):
    app, alice, bob, admin, member, gateway = accounts(
        tmp_path, AuthRuntimeConfig(user_daily_image_limit=1)
    )
    child = add_child(alice)
    response = alice.post(
        "/api/storybooks/generate",
        json={"child_id": child, "custom_idea": "小熊散步", "wait_for_images": True},
    )
    assert response.status_code == 429
    assert gateway.images == 1 and gateway.llm == 1
    books = StorybookRepository(tmp_path / "api.db").list_books(admin["id"], child)
    assert len(books) == 1 and books[0].status == "partial"
    assert sum(bool(p.image_url) for p in books[0].pages) == 1
    assert alice.post(f"/api/storybooks/{child}/{books[0].id}/pages/1/repaint").status_code == 429
    assert gateway.images == 1

def test_daily_budget_error_and_failed_image_refund(tmp_path):
    app, alice, bob, admin, member, gateway = accounts(
        tmp_path, AuthRuntimeConfig(user_daily_budget_usd=0.02)
    )
    child = add_child(alice)
    response = alice.post("/api/magic-canvas", json={"child_id": child})
    assert response.status_code == 429 and response.json()["code"] == "daily_budget_exceeded"
    assert gateway.images == 0
    assert alice.get("/api/auth/me").json()["quota"]["ai_calls"] == 0
    # A failed remote render must release its atomic image reservation.
    from early_learning.quota_gateway import QuotaGateway
    from qinzi_hub.domain.auth import UserQuotaPolicy
    from qinzi_hub.repository.ai_usage_repo import AiUsageRepository

    class FailedImage(LiveMock):
        def render_drawing(self, *args, **kwargs):
            return ImageRenderResult(image_bytes=None, ext="webp", model_used="failed")

    usage = AiUsageRepository(tmp_path / "api.db")
    wrapped = QuotaGateway(FailedImage(), usage, UserQuotaPolicy(), admin["id"])
    assert wrapped.render_drawing("test").image_bytes is None
    failed_usage = usage.get_daily_usage(admin["id"], policy=UserQuotaPolicy())
    assert failed_usage.image_calls == 0 and failed_usage.ai_calls == 1

"""Administrator account lifecycle and live user quota overrides."""

from pathlib import Path

import pytest
from auth_api_support import CSRF, TEST_PASSPHRASE, accounts
from early_learning.quota_gateway import QuotaGateway
from fastapi.testclient import TestClient
from qinzi_hub.domain.auth import UserQuotaPolicy
from qinzi_hub.repository.ai_usage_repo import AiUsageRepository


def test_admin_user_list_summary_status_and_disable_kickout(tmp_path: Path) -> None:
    app, alice, bob, admin, member, _ = accounts(tmp_path)
    bob.post("/api/speech/tts", json={"text": "hello"})
    response = alice.get("/api/admin/users")
    assert response.status_code == 200
    data = response.json()
    assert [u["id"] for u in data["users"]] == [admin["id"], member["id"]]
    assert "password_hash" not in response.text and "token_hash" not in response.text
    summary = data["summary"]
    assert (
        summary["total_users"],
        summary["active_users"],
        summary["total_ai_calls"],
        summary["total_tts_calls"],
    ) == (2, 2, 1, 1)
    assert summary["total_image_calls"] == summary["total_stt_calls"] == 0
    assert data["users"][1]["quota_override"] is None
    assert data["users"][1]["last_login_at"]
    assert (
        alice.patch(f"/api/admin/users/{admin['id']}/status", json={"is_active": False}).status_code
        == 400
    )
    assert alice.get("/api/auth/me").status_code == 200
    disabled = alice.patch(f"/api/admin/users/{member['id']}/status", json={"is_active": False})
    assert disabled.json()["user"]["is_active"] is False
    assert bob.get("/api/auth/me").status_code == 401
    assert (
        bob.post(
            "/api/auth/login", json={"username": "bob", "password": TEST_PASSPHRASE}
        ).status_code
        == 403
    )
    assert alice.get("/api/admin/users").json()["summary"]["active_users"] == 1
    assert (
        alice.patch(f"/api/admin/users/{member['id']}/status", json={"is_active": True}).status_code
        == 200
    )
    assert bob.get("/api/auth/me").status_code == 401
    assert (
        bob.post(
            "/api/auth/login", json={"username": "bob", "password": TEST_PASSPHRASE}
        ).status_code
        == 200
    )


def test_admin_reset_revokes_all_devices_and_validates_password(tmp_path: Path) -> None:
    app, alice, bob, _, member, _ = accounts(tmp_path)
    other = TestClient(app, headers=CSRF)
    assert (
        other.post(
            "/api/auth/login", json={"username": "bob", "password": TEST_PASSPHRASE}
        ).status_code
        == 200
    )
    path = f"/api/admin/users/{member['id']}/reset-password"
    for password in ("bad", " " * 8, "password\x00", "a" * 129):
        assert alice.post(path, json={"new_password": password}).status_code == 422
    result = alice.post(path, json={"new_password": "reset-password-789"})
    assert result.json() == {"reset": True, "user_id": member["id"], "revoked_sessions": 2}
    assert bob.get("/api/auth/me").status_code == other.get("/api/auth/me").status_code == 401
    assert (
        other.post(
            "/api/auth/login", json={"username": "bob", "password": "reset-password-789"}
        ).status_code
        == 200
    )
    assert alice.get("/api/auth/me").status_code == 200


def test_quota_override_updates_all_views_and_existing_gateway(tmp_path: Path) -> None:
    _, alice, bob, _, member, gateway = accounts(tmp_path)
    usage = AiUsageRepository(tmp_path / "api.db")
    existing = QuotaGateway(gateway, usage, UserQuotaPolicy(), member["id"])
    path = f"/api/admin/users/{member['id']}/quota"
    override = {"daily_budget_usd": 2.5, "daily_ai_call_limit": 1, "daily_image_limit": 2}
    result = alice.put(path, json=override)
    assert result.status_code == 200 and result.json()["quota_override"] == override
    assert existing.speak("first") == b"audio"
    assert bob.post("/api/speech/tts", json={"text": "blocked"}).status_code == 429
    for view in ("/api/auth/me", "/api/bootstrap", "/api/parent/dashboard"):
        quota = bob.get(view).json()["quota"]
        assert (quota["budget_limit_usd"], quota["ai_call_limit"], quota["image_limit"]) == (
            2.5,
            1,
            2,
        )
    admin_user = next(
        u for u in alice.get("/api/admin/users").json()["users"] if u["id"] == member["id"]
    )
    assert admin_user["quota_override"] == override and admin_user["today_quota"]["ai_calls"] == 1
    captured_during_override = QuotaGateway(
        gateway,
        usage,
        usage.resolve_user_quota_policy(member["id"], default_policy=UserQuotaPolicy()),
        member["id"],
        default_policy=UserQuotaPolicy(),
    )
    reset = alice.put(path, json={"reset_to_default": True}).json()
    assert reset["quota_override"] is None and reset["effective_quota"]["ai_call_limit"] == 60
    assert captured_during_override.speak("allowed after reset") == b"audio"
    assert bob.post("/api/speech/tts", json={"text": "allowed"}).status_code == 200
    assert alice.get("/api/auth/me").json()["quota"]["ai_calls"] == 0
    assert (
        alice.put(
            path, json={"daily_budget_usd": 0, "daily_ai_call_limit": 0, "daily_image_limit": 0}
        ).status_code
        == 200
    )
    existing.preflight_image()


@pytest.mark.parametrize(
    "payload",
    [
        {},
        {"daily_budget_usd": 1},
        {"daily_budget_usd": -1, "daily_ai_call_limit": 1, "daily_image_limit": 1},
        {"daily_budget_usd": 1001, "daily_ai_call_limit": 1, "daily_image_limit": 1},
        {"daily_budget_usd": 1, "daily_ai_call_limit": 100001, "daily_image_limit": 1},
        {"daily_budget_usd": 1, "daily_ai_call_limit": 1, "daily_image_limit": 10001},
        {"daily_budget_usd": "nan", "daily_ai_call_limit": 1, "daily_image_limit": 1},
    ],
)
def test_admin_quota_validation(tmp_path: Path, payload: dict[str, object]) -> None:
    _, alice, _, _, member, _ = accounts(tmp_path)
    assert alice.put(f"/api/admin/users/{member['id']}/quota", json=payload).status_code == 422


def test_admin_permissions_csrf_and_missing_users(tmp_path: Path) -> None:
    app, alice, bob, _, member, _ = accounts(tmp_path)
    for path, method, payload in (
        ("/api/admin/users", "GET", None),
        ("/api/admin/users/missing/status", "PATCH", {"is_active": False}),
        ("/api/admin/users/missing/reset-password", "POST", {"new_password": "password123"}),
        ("/api/admin/users/missing/quota", "PUT", {"reset_to_default": True}),
    ):
        assert bob.request(method, path, json=payload).status_code == 403
        anonymous = TestClient(app, headers=CSRF)
        assert anonymous.request(method, path, json=payload).status_code == 401
        if method != "GET":
            assert alice.request(method, path, json=payload).status_code == 404
            unsafe = TestClient(app)
            unsafe.cookies.update(alice.cookies)
            assert (
                unsafe.request(
                    method, path.replace("missing", member["id"]), json=payload
                ).status_code
                == 403
            )

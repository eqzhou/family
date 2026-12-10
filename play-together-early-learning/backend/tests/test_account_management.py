"""Account and device security contract regressions."""

from pathlib import Path

import pytest
from auth_api_support import CSRF, TEST_PASSPHRASE, accounts
from fastapi import FastAPI
from fastapi.testclient import TestClient


def login_device(app: FastAPI, username: str, password: str = TEST_PASSPHRASE) -> TestClient:
    client = TestClient(app, headers=CSRF)
    assert (
        client.post(
            "/api/auth/login", json={"username": username, "password": password}
        ).status_code
        == 200
    )
    return client


def test_rename_and_password_change_preserve_current_session(tmp_path: Path) -> None:
    app, alice, bob, admin, member, _ = accounts(tmp_path)
    other = login_device(app, "bob")
    current = next(
        s["id"] for s in bob.get("/api/auth/sessions").json()["sessions"] if s["is_current"]
    )
    renamed = bob.patch("/api/auth/me", json={"display_name": "  果果妈妈  "})
    assert renamed.status_code == 200 and renamed.json()["user"]["display_name"] == "果果妈妈"
    assert alice.get("/api/auth/me").json()["user"]["id"] == admin["id"]
    for name in ("", "  ", "长" * 41):
        assert bob.patch("/api/auth/me", json={"display_name": name}).status_code == 422
    wrong = bob.post(
        "/api/auth/change-password", json={"current_password": "wrong", "new_password": "x"}
    )
    assert wrong.status_code == 400 and wrong.json() == {"detail": "当前密码不正确"}
    assert bob.get("/api/auth/me").status_code == 200
    assert other.get("/api/auth/me").status_code == 200
    for password in ("short", " " * 8, "x" * 129, "password\x00"):
        invalid = bob.post(
            "/api/auth/change-password",
            json={"current_password": TEST_PASSPHRASE, "new_password": password},
        )
        assert invalid.status_code == 422
    changed = bob.post(
        "/api/auth/change-password",
        json={"current_password": TEST_PASSPHRASE, "new_password": "new-password-456"},
    )
    assert changed.json() == {"changed": True, "revoked_other_sessions": 1}
    assert bob.get("/api/auth/me").json()["user"]["id"] == member["id"]
    assert bob.get("/api/auth/sessions").json()["sessions"][0]["id"] == current
    assert other.get("/api/auth/me").status_code == 401
    login_device(app, "bob", "new-password-456")
    assert (
        other.post(
            "/api/auth/login", json={"username": "bob", "password": TEST_PASSPHRASE}
        ).status_code
        == 401
    )


def test_sessions_are_safe_and_deletion_is_tenant_scoped(tmp_path: Path) -> None:
    app, alice, bob, _, _, _ = accounts(tmp_path)
    other = login_device(app, "bob")
    listed = bob.get("/api/auth/sessions")
    assert listed.status_code == 200 and "token_hash" not in listed.text
    sessions = listed.json()["sessions"]
    assert len(sessions) == 2 and sum(s["is_current"] for s in sessions) == 1
    assert all(
        set(s)
        == {
            "id",
            "created_at",
            "expires_at",
            "last_seen_at",
            "user_agent",
            "ip_address",
            "is_current",
        }
        for s in sessions
    )
    target = next(s["id"] for s in sessions if not s["is_current"])
    assert alice.delete(f"/api/auth/sessions/{target}").status_code == 404
    assert bob.delete("/api/auth/sessions/missing").status_code == 404
    assert bob.delete(f"/api/auth/sessions/{target}").json() == {
        "revoked": True,
        "id": target,
        "was_current": False,
    }
    assert other.get("/api/auth/me").status_code == 401
    login_device(app, "bob")
    assert bob.post("/api/auth/sessions/revoke-others").json() == {"revoked_count": 1}
    assert bob.post("/api/auth/sessions/revoke-others", json={}).json() == {"revoked_count": 0}
    current = bob.get("/api/auth/sessions").json()["sessions"][0]["id"]
    response = bob.delete(f"/api/auth/sessions/{current}")
    assert response.json()["was_current"] is True
    assert "Max-Age=0" in response.headers["set-cookie"]
    assert bob.get("/api/auth/me").status_code == 401


@pytest.mark.parametrize(
    "path,method,payload",
    [
        ("/api/auth/me", "PATCH", {"display_name": "妈妈"}),
        (
            "/api/auth/change-password",
            "POST",
            {"current_password": "bad", "new_password": "password123"},
        ),
        ("/api/auth/sessions/revoke-others", "POST", {}),
        ("/api/auth/sessions/missing", "DELETE", None),
    ],
)
def test_account_mutations_require_csrf(
    tmp_path: Path, path: str, method: str, payload: dict[str, str] | None
) -> None:
    app, _, bob, _, _, _ = accounts(tmp_path)
    client = TestClient(app)
    client.cookies.update(bob.cookies)
    assert client.request(method, path, json=payload).status_code == 403


@pytest.mark.parametrize("operation", ["logout", "delete", "reset"])
def test_secure_cookie_clearing_matches_forwarded_https(tmp_path: Path, operation: str) -> None:
    app, alice, _, admin, _, _ = accounts(tmp_path)
    alice.headers.update({"X-Forwarded-Proto": "https", "Origin": "https://testserver"})
    if operation == "logout":
        result = alice.post("/api/auth/logout")
    elif operation == "delete":
        current = alice.get("/api/auth/sessions").json()["sessions"][0]["id"]
        result = alice.delete(f"/api/auth/sessions/{current}")
    else:
        result = alice.post(
            f"/api/admin/users/{admin['id']}/reset-password",
            json={"new_password": "reset-pass-123"},
        )
    assert result.status_code == 200
    assert "Secure" in result.headers["set-cookie"] and "Max-Age=0" in result.headers["set-cookie"]


@pytest.mark.parametrize("operation", ["delete", "reset"])
def test_clear_cookie_strips_sliding_renewal_cookie_in_same_response(
    tmp_path: Path, operation: str
) -> None:
    from datetime import timedelta

    from qinzi_hub.repository.auth_repo import AuthRepository
    from qinzi_hub.safety.session_auth import format_utc_iso, utc_now

    app, alice, _, admin, _, _ = accounts(tmp_path)
    current = alice.get("/api/auth/sessions").json()["sessions"][0]["id"]
    # Move expiry into the sliding renewal window (< 50% of 90-day TTL remaining)
    AuthRepository(tmp_path / "api.db").renew_session(
        current,
        new_expires_at=format_utc_iso(utc_now() + timedelta(days=10)),
        last_seen_at=format_utc_iso(utc_now() - timedelta(hours=1)),
    )
    if operation == "delete":
        result = alice.delete(f"/api/auth/sessions/{current}")
    else:
        result = alice.post(
            f"/api/admin/users/{admin['id']}/reset-password",
            json={"new_password": "reset-pass-456"},
        )
    assert result.status_code == 200
    cookies = result.headers.get_list("set-cookie")
    assert cookies and all("Max-Age=0" in header for header in cookies)
    assert alice.get("/api/auth/me").status_code == 401

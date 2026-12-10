"""End-to-end account, CSRF, tenant isolation and daily AI quota HTTP regressions."""

from datetime import timedelta

import pytest
from auth_api_support import CSRF, TEST_PASSPHRASE, LiveMock, accounts, register
from early_learning.api.app import create_app
from fastapi.testclient import TestClient
from qinzi_hub.gateway.env_slots import AuthRuntimeConfig
from qinzi_hub.repository.sqlite_conn import open_sqlite_connection
from qinzi_hub.safety.session_auth import format_utc_iso, hash_session_token, utc_now


def test_every_business_route_requires_login_and_csrf(tmp_path):
    app = create_app(
        db_path=tmp_path / "public.db", gateway=LiveMock(), auth_config=AuthRuntimeConfig()
    )
    client = TestClient(app, headers=CSRF)
    # Exercise every registered HTTP business path using its real route metadata.
    for path, item in app.openapi()["paths"].items():
        if path in {
            "/api/health",
            "/api/auth/status",
            "/api/auth/register",
            "/api/auth/login",
            "/api/auth/logout",
        } or not path.startswith("/api/"):
            continue
        for method in item:
            if method not in {"get", "post", "put", "patch", "delete"}:
                continue
            url = path
            for key in ("child_id", "session_id", "book_id", "sticker_id", "invite_id", "filename"):
                url = url.replace("{" + key + "}", "unknown")
            url = url.replace("{page_number}", "1")
            assert client.request(method, url, json={}).status_code == 401, (method, url)
    assert client.get("/api/health").json() == {"ok": True}
    assert client.get("/api/auth/status").json() == {
        "required": True,
        "authenticated": False,
        "hasUsers": False,
        "inviteRequired": False,
        "bootstrapBlocked": False,
        "user": None,
    }
    assert client.post("/api/auth/logout").json() == {"authenticated": False}
    # Both public authentication mutations and protected mutations reject missing/bad CSRF.
    for headers in (
        {},
        {"Origin": "http://testserver"},
        {"X-Requested-With": "fetch"},
        {"X-Requested-With": "fetch", "Origin": "https://evil.example"},
    ):
        raw = TestClient(app, headers=headers)
        assert (
            raw.post(
                "/api/auth/register", json={"username": "alice", "password": TEST_PASSPHRASE}
            ).status_code
            == 403
        )
        assert (
            raw.post(
                "/api/auth/login", json={"username": "alice", "password": TEST_PASSPHRASE}
            ).status_code
            == 403
        )
        assert raw.post("/api/auth/logout").status_code == 403
    register(client, "alice")
    for path in (
        "/api/parent/children",
        "/api/sessions/start",
        "/api/speech/tts",
        "/api/speech/stt",
        "/api/magic-canvas",
    ):
        assert (
            client.post(path, headers={"Origin": "https://evil.example"}, json={}).status_code
            == 403
        )

def test_sessions_slide_logout_expire_disabled_and_secure_proxy_cookie(tmp_path):
    app, alice, bob, admin, member, gateway = accounts(tmp_path)
    token = alice.cookies.get("family_session")
    db = tmp_path / "api.db"
    with open_sqlite_connection(db) as conn:
        conn.execute(
            "UPDATE auth_sessions SET expires_at=? WHERE token_hash=?",
            (format_utc_iso(utc_now() + timedelta(days=1)), hash_session_token(token)),
        )
    response = alice.get("/api/auth/me")
    assert response.status_code == 200 and "family_session=" in response.headers["set-cookie"]
    assert response.headers["Cache-Control"] == "private, no-store"
    assert alice.post("/api/auth/logout").json() == {"authenticated": False}
    alice.cookies.set("family_session", token)
    assert alice.get("/api/bootstrap").status_code == 401
    assert alice.post("/api/auth/logout").status_code == 200
    with open_sqlite_connection(db) as conn:
        conn.execute(
            "UPDATE auth_sessions SET expires_at=? WHERE user_id=?",
            (format_utc_iso(utc_now() - timedelta(seconds=1)), member["id"]),
        )
    assert bob.get("/api/auth/me").status_code == 401
    with open_sqlite_connection(db) as conn:
        conn.execute("UPDATE users SET is_active=0 WHERE id=?", (member["id"],))
    assert (
        bob.post("/api/auth/login", json={"username": "bob", "password": TEST_PASSPHRASE}).status_code
        == 403
    )
    secure = TestClient(
        app,
        headers={
            "X-Requested-With": "fetch",
            "Origin": "https://kids.example",
            "X-Forwarded-Proto": "https",
            "X-Forwarded-Host": "kids.example",
        },
    )
    response = secure.post("/api/auth/login", json={"username": "alice", "password": TEST_PASSPHRASE})
    assert response.status_code == 200
    assert all(
        flag in response.headers["set-cookie"]
        for flag in ("Secure", "HttpOnly", "SameSite=lax", "Max-Age=7776000", "Path=/")
    )

@pytest.mark.parametrize("dimension", ["ip", "username"])
def test_double_dimension_login_and_registration_rate_limit(tmp_path, dimension):
    app = create_app(
        db_path=tmp_path / "rate.db",
        gateway=LiveMock(),
        auth_config=AuthRuntimeConfig(registration_invite_code="required"),
    )
    client = TestClient(app, headers=CSRF)
    count = 12 if dimension == "ip" else 8
    for i in range(count + 1):
        headers = {
            "X-Forwarded-For": f"10.0.0.{i}, "
            + ("203.0.113.9" if dimension == "ip" else f"203.0.113.{i}")
        }
        name = f"spray{i}" if dimension == "ip" else "victim"
        response = client.post(
            "/api/auth/login", json={"username": name, "password": "wrong"}, headers=headers
        )
        assert response.status_code == (401 if i < count else 429)
    assert response.json()["code"] == "rate_limited" and int(response.headers["Retry-After"]) > 0
    # Registration shares the two-dimensional failure limiter.
    assert (
        client.post(
            "/api/auth/register", json={"username": name, "password": TEST_PASSPHRASE}, headers=headers
        ).status_code
        == 429
    )

def test_environment_invite_first_registration_and_username_validation(tmp_path, monkeypatch):
    # Load the legacy env fallback through the real application configuration path.
    monkeypatch.setattr(
        "early_learning.api.app.load_env_map", lambda: {"FAMILY_ACCESS_CODE": "old-family-code"}
    )
    app = create_app(db_path=tmp_path / "env.db", gateway=LiveMock())
    client = TestClient(app, headers=CSRF)
    assert client.get("/api/auth/status").json()["inviteRequired"] is True
    register(client, "alice", status=403)
    assert client.get("/api/auth/status").json()["hasUsers"] is False
    result = register(client, "Alice", "old-family-code")
    assert result["user"]["role"] == "admin" and result["user"]["username"] == "alice"
    register(client, "alice", "old-family-code", 409)
    register(client, "bad username", "old-family-code", 422)
    assert (
        client.post(
            "/api/auth/register",
            json={"username": "shortpass", "password": "abc", "invite_code": "old-family-code"},
        ).status_code
        == 422
    )
    raw = TestClient(app, headers=CSRF)
    raw.cookies.set("family_access_token", "obsolete-gate-token")
    assert raw.get("/api/bootstrap").status_code == 401

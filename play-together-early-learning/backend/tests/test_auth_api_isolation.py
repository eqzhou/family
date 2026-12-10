"""End-to-end account, CSRF, tenant isolation and daily AI quota HTTP regressions."""

import secrets
from datetime import timedelta

import pytest
from early_learning.api.app import create_app
from fastapi.testclient import TestClient
from qinzi_hub.domain.models import BudgetSummary, MaskedSlotSummary
from qinzi_hub.gateway.env_slots import AuthRuntimeConfig
from qinzi_hub.gateway.image_studio import ImageRenderResult
from qinzi_hub.gateway.mock_gateway import DeterministicMockAdapter
from qinzi_hub.repository.sqlite_conn import open_sqlite_connection
from qinzi_hub.repository.storybook_store import StorybookRepository
from qinzi_hub.safety.session_auth import format_utc_iso, hash_session_token, utc_now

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


def test_cross_user_all_child_routes_sessions_drawings_and_delete_cleanup(tmp_path):
    app, alice, bob, admin, member, gateway = accounts(tmp_path)
    child = add_child(alice)
    session = alice.post("/api/sessions/start", json={"child_id": child, "track": "math"}).json()
    sticker = alice.post("/api/magic-canvas", json={"child_id": child}).json()
    assert alice.get(sticker["image_url"]).content == b"image"
    assert bob.get(sticker["image_url"]).status_code == 404
    assert TestClient(app).get(sticker["image_url"]).status_code == 401
    legacy = tmp_path / "drawings" / "old.webp"
    legacy.write_bytes(b"old")
    assert alice.get("/api/drawings/old.webp").content == b"old"
    assert bob.get("/api/drawings/old.webp").status_code == 404
    assert bob.get("/api/drawings/..%5Csecret").status_code == 404
    routes = [
        ("get", f"/api/vocab/{child}", None),
        ("get", f"/api/printable/{child}", None),
        ("get", f"/api/stickers/{child}", None),
        ("get", f"/api/storybooks/{child}", None),
        ("post", f"/api/vocab/{child}/practice", {"word_id": "cat"}),
        ("post", "/api/sessions/start", {"child_id": child}),
        ("post", "/api/magic-canvas", {"child_id": child}),
        ("post", "/api/storybooks/generate", {"child_id": child, "custom_idea": "小熊散步"}),
        ("put", f"/api/parent/profile/{child}", {"display_name": "stolen"}),
        ("delete", f"/api/parent/children/{child}", None),
        (
            "post",
            f"/api/english/{child}/roleplay/reply",
            {"scenario_id": "shop", "child_utterance": "hello"},
        ),
        ("post", f"/api/english/{child}/lab/record", {"skill_id": "cat"}),
        ("post", f"/api/math-labs/{child}/record", {"skill_id": "count"}),
        ("get", f"/api/math-labs/{child}/challenge", None),
        ("delete", f"/api/stickers/{child}/{sticker['id']}", None),
        ("post", "/api/parent/unlock", {"child_id": child, "pin": "1234"}),
        (
            "post",
            f"/api/sessions/{session['session_id']}/submit",
            {"step_id": session["steps"][0]["step_id"], "answer": "1"},
        ),
        ("post", f"/api/sessions/{session['session_id']}/heartbeat", {"child_id": child}),
    ]
    for method, url, body in routes:
        assert bob.request(method, url, json=body).status_code == 404, (method, url)
    book = alice.post(
        "/api/storybooks/generate",
        json={"child_id": child, "custom_idea": "小熊散步", "wait_for_images": True},
    ).json()
    for method, url in [
        ("get", f"/api/storybooks/{child}/{book['id']}"),
        ("delete", f"/api/storybooks/{child}/{book['id']}"),
        ("post", f"/api/storybooks/{child}/{book['id']}/pages/1/repaint"),
    ]:
        assert bob.request(method, url).status_code == 404
    db = tmp_path / "api.db"
    with open_sqlite_connection(db) as conn:
        conn.execute(
            "INSERT OR REPLACE INTO user_settings (user_id,key,value) VALUES (?, 'parent_pin', '9999')",
            (admin["id"],),
        )
    bob_child = add_child(bob)
    assert bob.post("/api/parent/unlock", json={"child_id": bob_child, "pin": "1234"}).json()[
        "unlocked"
    ]
    assert not bob.post("/api/parent/unlock", json={"child_id": bob_child, "pin": "9999"}).json()[
        "unlocked"
    ]
    assert alice.delete(f"/api/parent/children/{child}").status_code == 200
    assert alice.get(sticker["image_url"]).status_code == 404
    assert all(alice.get(page["image_url"]).status_code == 404 for page in book["pages"])
    assert (
        alice.post(
            f"/api/sessions/{session['session_id']}/heartbeat", json={"child_id": child}
        ).status_code
        == 404
    )
    assert bob.get("/api/bootstrap").json()["children"][0]["id"] == bob_child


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


def test_file_and_audio_responses_preserve_sliding_cookie(tmp_path):
    app, alice, bob, admin, member, gateway = accounts(tmp_path)
    child = add_child(alice)
    sticker = alice.post("/api/magic-canvas", json={"child_id": child}).json()
    token = alice.cookies.get("family_session")
    for url, body in [(sticker["image_url"], None), ("/api/speech/tts", {"text": "hello"})]:
        with open_sqlite_connection(tmp_path / "api.db") as conn:
            conn.execute(
                "UPDATE auth_sessions SET expires_at=? WHERE token_hash=?",
                (format_utc_iso(utc_now() + timedelta(days=1)), hash_session_token(token)),
            )
        response = alice.get(url) if body is None else alice.post(url, json=body)
        assert response.status_code == 200 and "family_session=" in response.headers["set-cookie"]

"""Unit tests for Phase 1 auth domain, password hashing, session/CSRF, quota, and isolation."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Annotated

from early_learning.api.auth_deps import (
    AuthContext,
    install_auth_context,
    require_admin,
    require_principal,
    verify_csrf,
)
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from qinzi_hub.domain.auth import (
    AuthSession,
    Principal,
)
from qinzi_hub.safety.session_auth import (
    SESSION_COOKIE_NAME,
    format_utc_iso,
    generate_session_token,
    hash_session_token,
)


def test_fastapi_auth_deps_enforce_auth_admin_csrf_and_sliding_renewal() -> None:
    class InMemorySessionStore:
        def __init__(self) -> None:
            self.records: dict[str, tuple[Principal, AuthSession]] = {}
            self.renewed: list[str] = []

        def resolve_session(self, token_hash: str) -> tuple[Principal, AuthSession] | None:
            return self.records.get(token_hash)

        def renew_session(self, session_id: str, *, new_expires_at: str, last_seen_at: str) -> None:
            self.renewed.append(f"{session_id}:{new_expires_at}:{last_seen_at}")

    store = InMemorySessionStore()
    now = datetime.now(UTC)
    member_token = generate_session_token()
    admin_token = generate_session_token()
    store.records[hash_session_token(member_token)] = (
        Principal(user_id="usr_m1", username="m1", display_name="M1", role="member"),
        AuthSession(
            id="ses_m1",
            user_id="usr_m1",
            token_hash=hash_session_token(member_token),
            created_at=format_utc_iso(now - timedelta(days=60)),
            expires_at=format_utc_iso(now + timedelta(days=30)),  # within 45d sliding window
            last_seen_at=format_utc_iso(now - timedelta(days=1)),
        ),
    )
    store.records[hash_session_token(admin_token)] = (
        Principal(user_id="usr_a1", username="a1", display_name="A1", role="admin"),
        AuthSession(
            id="ses_a1",
            user_id="usr_a1",
            token_hash=hash_session_token(admin_token),
            created_at=format_utc_iso(now),
            expires_at=format_utc_iso(now + timedelta(days=89)),
            last_seen_at=format_utc_iso(now),
        ),
    )

    app = FastAPI()
    install_auth_context(app, AuthContext(session_store=store, session_ttl_days=90))

    @app.get("/me")
    def me(principal: Annotated[Principal, Depends(require_principal)]):
        return {"user_id": principal.user_id}

    @app.post("/admin-only", dependencies=[Depends(verify_csrf)])
    def admin_only(admin: Annotated[Principal, Depends(require_admin)]):
        return {"admin": admin.user_id}

    client = TestClient(app, base_url="https://kids.example.com")
    assert client.get("/me").status_code == 401

    client.cookies.set(SESSION_COOKIE_NAME, member_token)
    res = client.get("/me")
    assert res.status_code == 200
    assert res.json() == {"user_id": "usr_m1"}
    assert len(store.renewed) == 1
    assert SESSION_COOKIE_NAME in res.headers.get("set-cookie", "")

    # Missing CSRF header -> 403
    assert client.post("/admin-only").status_code == 403
    # Valid CSRF header, but member is not admin -> 403
    assert (
        client.post(
            "/admin-only",
            headers={"Origin": "https://kids.example.com", "X-Requested-With": "fetch"},
        ).status_code
        == 403
    )

    client.cookies.clear()
    client.cookies.set(SESSION_COOKIE_NAME, admin_token)
    assert (
        client.post(
            "/admin-only",
            headers={"Origin": "https://evil.example.com", "X-Requested-With": "fetch"},
        ).status_code
        == 403
    )
    ok_res = client.post(
        "/admin-only",
        headers={"Origin": "https://kids.example.com", "X-Requested-With": "fetch"},
    )
    assert ok_res.status_code == 200
    assert ok_res.json() == {"admin": "usr_a1"}

    # Reverse-proxy forwarded headers (e.g. Caddy TLS termination) match https Origin
    proxy_client = TestClient(app, base_url="http://127.0.0.1:8010")
    proxy_client.cookies.set(SESSION_COOKIE_NAME, admin_token)
    proxy_res = proxy_client.post(
        "/admin-only",
        headers={
            "X-Forwarded-Proto": "https",
            "X-Forwarded-Host": "kids.example.com",
            "Origin": "https://kids.example.com",
            "X-Requested-With": "fetch",
        },
    )
    assert proxy_res.status_code == 200

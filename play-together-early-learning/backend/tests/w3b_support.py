"""Comprehensive integration & boundary tests for Slice W3B."""

from __future__ import annotations

from datetime import timedelta

from fastapi.testclient import TestClient
from qinzi_hub.repository.auth_repo import AuthRepository
from qinzi_hub.safety.password import hash_password
from qinzi_hub.safety.session_auth import (
    CSRF_HEADER_NAME,
    SESSION_COOKIE_NAME,
    format_utc_iso,
    generate_session_token,
    hash_session_token,
    utc_now,
)

_TINY_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\xcf\xc0"
    b"\x00\x00\x03\x01\x01\x00\x18\xdd\x8d\xb0\x00\x00\x00\x00IEND\xaeB`\x82"
)


def _login_client(app, auth_repo: AuthRepository, username: str) -> tuple[TestClient, str]:
    is_first = auth_repo.count_users() == 0
    user = auth_repo.register_user(
        username=username,
        display_name=username,
        password_hash=hash_password("TestPass123!"),
        invite_code="" if is_first else "TEST-INV",
        env_invite_code="" if is_first else "TEST-INV",
        allow_local_bootstrap=is_first,
    )
    raw_token = generate_session_token()
    auth_repo.create_session(
        user_id=user.id,
        token_hash=hash_session_token(raw_token),
        expires_at=format_utc_iso(utc_now() + timedelta(days=7)),
    )
    client = TestClient(app, base_url="http://testserver")
    client.cookies.set(SESSION_COOKIE_NAME, raw_token)
    client.headers.update({"Origin": "http://testserver", CSRF_HEADER_NAME: "1"})
    return client, user.id


def _upload_media(
    client: TestClient, child_id: str, kind: str, mime: str, data: bytes
) -> dict[str, object]:
    ext = "png" if mime == "image/png" else "wav"
    res = client.post(
        "/api/media/upload",
        data={"child_id": child_id, "kind": kind, "caption_zh": "test"},
        files={"file": (f"sample.{ext}", data, mime)},
    )
    assert res.status_code == 201, res.text
    return res.json()

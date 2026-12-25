"""Tests for CORS X-Parent-Pin preflight and standalone companion app security baseline."""

from __future__ import annotations

from datetime import timedelta
from pathlib import Path

from early_learning.api.app import create_app as create_main_app
from family_moments.api.app import create_app as create_moments_app
from fastapi.testclient import TestClient
from qinzi_hub.gateway.env_slots import AuthRuntimeConfig
from qinzi_hub.gateway.mock_gateway import DeterministicMockAdapter
from qinzi_hub.repository.auth_repo import AuthRepository
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.safety.password import hash_password
from qinzi_hub.safety.session_auth import (
    SESSION_COOKIE_NAME,
    format_utc_iso,
    generate_session_token,
    hash_session_token,
    parse_utc_iso,
    utc_now,
)
from story_nest.api.app import create_app as create_story_app
from tiny_steps.api.app import create_app as create_tiny_app
from weekend_outing.api.app import create_app as create_outing_app


def _seed_user_and_child(
    db_path: Path, *, session_remaining_days: int = 30
) -> tuple[str, str, str, str]:
    auth_repo = AuthRepository(db_path)
    repo = SQLiteLearnerRepository(db_path)
    user = auth_repo.register_user(
        username="standalone_tester",
        display_name="测试家长",
        password_hash=hash_password("StrongPass123!"),
        invite_code=None,
        env_invite_code="",
        allow_local_bootstrap=True,
    )
    child = repo.create_child(
        user.id,
        display_name="小豆",
        age_years=5.0,
        mode="explorer",
    )
    raw_token = generate_session_token()
    now = utc_now()
    session = auth_repo.create_session(
        user_id=user.id,
        token_hash=hash_session_token(raw_token),
        expires_at=format_utc_iso(now + timedelta(days=session_remaining_days)),
        user_agent="pytest",
        ip_address="127.0.0.1",
    )
    return user.id, child.id, raw_token, session.id


def test_main_app_cors_preflight_allows_x_parent_pin(tmp_path: Path) -> None:
    origin = "https://family.example.test"
    config = AuthRuntimeConfig(
        registration_invite_code="INVITE123",
        csrf_allowed_origins=(origin,),
    )
    app = create_main_app(
        db_path=tmp_path / "cors.db",
        gateway=DeterministicMockAdapter(),
        auth_config=config,
    )
    client = TestClient(app)
    resp = client.options(
        "/api/parent/profile/sister",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "PUT",
            "Access-Control-Request-Headers": "Content-Type, X-Requested-With, X-Parent-Pin",
        },
    )
    assert resp.status_code == 200
    assert resp.headers.get("access-control-allow-origin") == origin
    allowed_headers = {
        h.strip().lower() for h in resp.headers.get("access-control-allow-headers", "").split(",")
    }
    assert {"content-type", "x-requested-with", "x-parent-pin"}.issubset(allowed_headers)


def test_standalone_apps_enforce_auth_csrf_body_limit_cors_and_sliding_renewal(
    tmp_path: Path,
) -> None:
    db_path = tmp_path / "standalone.db"
    origin = "https://companion.example.test"
    config = AuthRuntimeConfig(
        registration_invite_code="INVITE123",
        session_ttl_days=90,
        csrf_allowed_origins=(origin,),
    )
    _user_id, child_id, raw_token, session_id = _seed_user_and_child(
        db_path, session_remaining_days=20  # within 50% sliding renewal window of 90 days
    )

    cases = [
        (
            "story_nest",
            create_story_app(
                db_path=db_path, gateway=DeterministicMockAdapter(), auth_config=config
            ),
            f"/api/bedtime/{child_id}/playlist",
            f"/api/bedtime/{child_id}/tales",
            {"series_id": "moon_bunny", "mood": "cozy"},
        ),
        (
            "tiny_steps",
            create_tiny_app(db_path=db_path, auth_config=config),
            f"/api/growth-album/{child_id}",
            f"/api/growth-album/{child_id}/milestones",
            {"category": "proud_moment", "title_zh": "自己系鞋带"},
        ),
        (
            "family_moments",
            create_moments_app(db_path=db_path, auth_config=config),
            f"/api/family-moments/{child_id}",
            f"/api/family-moments/{child_id}/habits",
            {"title_zh": "睡前刷牙", "reward_stars": 1},
        ),
        (
            "weekend_outing",
            create_outing_app(
                db_path=db_path, gateway=DeterministicMockAdapter(), auth_config=config
            ),
            "/api/weekend-outing/places",
            "/api/weekend-outing/places",
            {"name_zh": "莲花山公园", "setting_type": "outdoor"},
        ),
    ]

    auth_repo = AuthRepository(db_path)

    for name, app, get_path, post_path, _body in cases:
        anon = TestClient(app)
        client = TestClient(app)
        client.cookies.set(SESSION_COOKIE_NAME, raw_token)

        # 1. Unauthenticated request -> 401
        unauth = anon.get(get_path)
        assert unauth.status_code == 401, f"{name} should reject unauthenticated GET"

        # 2. Oversized body (> 1 MiB) -> 413 via shared MaxBodySizeMiddleware
        huge = b'{"x":"' + (b"a" * 1_100_000) + b'"}'
        over = client.post(
            post_path,
            content=huge,
            headers={
                "Content-Type": "application/json",
                "Origin": "http://testserver",
                "X-Requested-With": "fetch",
            },
        )
        assert over.status_code == 413, f"{name} should reject >1MiB body with 413"

        # 3. Missing CSRF header on mutation -> 403
        no_csrf = client.post(post_path, json={"dummy": True})
        assert no_csrf.status_code == 403, f"{name} should enforce CSRF on mutations"

        # 4. CORS preflight allows X-Parent-Pin
        preflight = anon.options(
            post_path,
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "Content-Type, X-Requested-With, X-Parent-Pin",
            },
        )
        assert preflight.status_code == 200, f"{name} CORS preflight failed"
        assert "x-parent-pin" in preflight.headers.get("access-control-allow-headers", "").lower()

        # 5. Authenticated GET succeeds with private, no-store cache header
        ok_resp = client.get(get_path)
        assert ok_resp.status_code == 200, f"{name} authenticated GET failed"
        assert ok_resp.headers.get("cache-control") == "private, no-store"

    # 6. Verify sliding renewal extended expires_at beyond the initial 20 days
    resolved = auth_repo.resolve_session(hash_session_token(raw_token))
    assert resolved is not None
    _, renewed_session = resolved
    assert renewed_session.id == session_id
    remaining_days = (parse_utc_iso(renewed_session.expires_at) - utc_now()).total_seconds() / 86400
    assert remaining_days > 80

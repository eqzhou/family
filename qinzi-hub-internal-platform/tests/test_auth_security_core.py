"""Unit tests for Phase 1 auth domain, password hashing, session/CSRF, quota, and isolation."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Annotated

import pytest
from early_learning.api.auth_deps import (
    AuthContext,
    install_auth_context,
    require_admin,
    require_principal,
    verify_csrf,
)
from early_learning.artwork import (
    remove_owned_drawing_file,
    resolve_user_drawing_path,
    save_user_drawing_file,
)
from early_learning.orchestrator.session import LearningSessionOrchestrator
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError
from qinzi_hub.domain.auth import (
    LEGACY_USER_ID,
    AuthSession,
    InviteCode,
    Principal,
    User,
    UserDailyQuota,
    UserQuotaPolicy,
    generate_child_id,
    generate_invite_id,
    generate_session_id,
    generate_user_id,
)
from qinzi_hub.domain.models import BudgetSummary, MaskedSlotSummary
from qinzi_hub.gateway.env_slots import load_auth_runtime_config
from qinzi_hub.gateway.mock_gateway import DeterministicMockAdapter
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.safety.password import (
    hash_password,
    validate_password,
    validate_username,
    verify_password,
)
from qinzi_hub.safety.quota import (
    evaluate_user_quota,
    sanitize_budget_summary_for_principal,
)
from qinzi_hub.safety.session_auth import (
    SESSION_COOKIE_NAME,
    DualDimensionRateLimiter,
    compute_session_expiry,
    extract_client_ip,
    format_utc_iso,
    generate_session_token,
    hash_session_token,
    is_secure_request,
    is_session_expired,
    should_renew_session,
    verify_csrf_headers,
    verify_session_token,
)


def test_domain_models_are_immutable_and_redact_secrets() -> None:
    assert generate_user_id().startswith("usr_")
    assert generate_child_id().startswith("ch_")
    assert generate_session_id().startswith("ses_")
    assert generate_invite_id().startswith("inv_")

    user = User(
        id="usr_1234567890ab",
        username="alice",
        display_name="Alice Mom",
        password_hash="scrypt$16384$8$1$salt$digest",
        role="admin",
        created_at="2026-12-10T00:00:00Z",
        updated_at="2026-12-10T00:00:00Z",
    )
    assert "digest" not in repr(user)
    with pytest.raises(ValidationError):
        user.role = "member"  # type: ignore[misc]

    public = user.to_public()
    assert not hasattr(public, "password_hash")
    principal = user.to_principal(session_id="ses_abc", is_legacy_owner=True)
    assert principal.is_admin is True
    assert principal.is_legacy_owner is True

    now = datetime(2026, 12, 10, 12, 0, tzinfo=UTC)
    active = InviteCode(
        id="inv_1",
        code="FAM-ABCD-1234",
        created_by="usr_1",
        max_uses=2,
        used_count=1,
        expires_at="2026-12-11T00:00:00Z",
        created_at="2026-12-10T00:00:00Z",
    )
    assert active.is_usable(now=now) is True
    assert active.model_copy(update={"used_count": 2}).is_usable(now=now) is False
    assert (
        active.model_copy(update={"revoked_at": "2026-12-10T01:00:00Z"}).is_usable(now=now) is False
    )
    assert (
        active.model_copy(update={"expires_at": "2026-12-10T11:59:59Z"}).is_usable(now=now) is False
    )


def test_scrypt_password_hashing_and_validation() -> None:
    h1 = hash_password("MyStrongPass123")
    h2 = hash_password("MyStrongPass123")
    assert h1.startswith("scrypt$16384$8$1$")
    assert h1 != h2  # unique 16-byte random salt per hash
    assert verify_password("MyStrongPass123", h1) is True
    assert verify_password("MyStrongPass123", h2) is True
    assert verify_password("WrongPass123", h1) is False

    # Malformed / tampered / unsupported hashes safely return False
    for bad in ("", "sha256$1$2$3$a$b", "scrypt$notint$8$1$aa$bb", "scrypt$16384$8$1$!!!$bbb"):
        assert verify_password("MyStrongPass123", bad) is False

    assert validate_username("  Alice_01 ") == "alice_01"
    for bad_user in ("ab", "a" * 33, "_leading", "has space", LEGACY_USER_ID):
        with pytest.raises(ValueError):
            validate_username(bad_user)

    validate_password("pass1234")
    for bad_pw in ("short", "        ", "a" * 129, "valid\x00pass"):
        with pytest.raises(ValueError):
            validate_password(bad_pw)


def test_session_token_hashing_and_90_day_sliding_renewal() -> None:
    raw = generate_session_token()
    assert len(raw) >= 40
    digest = hash_session_token(raw)
    assert len(digest) == 64
    assert digest != raw
    assert verify_session_token(raw, digest) is True
    assert verify_session_token(raw + "x", digest) is False

    t0 = datetime(2026, 1, 1, 0, 0, tzinfo=UTC)
    exp = compute_session_expiry(90, now=t0)
    exp_iso = format_utc_iso(exp)
    assert is_session_expired(exp_iso, now=t0 + timedelta(days=1)) is False
    assert should_renew_session(exp_iso, ttl_days=90, now=t0 + timedelta(days=10)) is False
    assert should_renew_session(exp_iso, ttl_days=90, now=t0 + timedelta(days=46)) is True
    assert is_session_expired(exp_iso, now=t0 + timedelta(days=90)) is True
    assert should_renew_session(exp_iso, ttl_days=90, now=t0 + timedelta(days=91)) is False


def test_dual_dimension_rate_limiter_blocks_ip_spray_and_username_bruteforce() -> None:
    limiter = DualDimensionRateLimiter(
        ip_max_attempts=3, username_max_attempts=2, window_seconds=300.0
    )
    # Distributed brute-force against same username from different IPs
    limiter.record_failure("10.0.0.1", "Alice", now=100.0)
    limiter.record_failure("10.0.0.2", "alice", now=110.0)
    allowed, retry = limiter.check("10.0.0.3", "alice", now=120.0)
    assert allowed is False
    assert retry >= 270

    # Successful login clears username bucket
    limiter.record_success("10.0.0.3", "alice")
    assert limiter.is_limited("10.0.0.3", "alice", now=121.0) is False

    # IP spray across many usernames triggers IP limit and success does not bypass IP limit
    limiter.record_failure("203.0.113.5", "u1", now=200.0)
    limiter.record_failure("203.0.113.5", "u2", now=201.0)
    limiter.record_failure("203.0.113.5", "u3", now=202.0)
    limiter.record_success("203.0.113.5", "u_valid")
    assert limiter.is_limited("203.0.113.5", "u4", now=205.0) is True
    # After sliding window elapses, IP is allowed again
    assert limiter.is_limited("203.0.113.5", "u4", now=505.0) is False


def test_csrf_same_origin_and_header_checks() -> None:
    assert (
        verify_csrf_headers(
            method="GET",
            request_origin="https://kids.example.com",
            origin_header=None,
            referer_header=None,
            requested_with_header=None,
        )[0]
        is True
    )

    # Missing X-Requested-With is rejected on POST
    ok, _ = verify_csrf_headers(
        method="POST",
        request_origin="https://kids.example.com",
        origin_header="https://kids.example.com",
        referer_header=None,
        requested_with_header=None,
    )
    assert ok is False

    # Same-origin Origin with default port matches
    ok, _ = verify_csrf_headers(
        method="POST",
        request_origin="https://kids.example.com:443",
        origin_header="https://kids.example.com",
        referer_header=None,
        requested_with_header="fetch",
    )
    assert ok is True

    # Cross-origin Origin or Origin: null is rejected
    for bad_origin in ("https://evil.example.com", "null", "http://kids.example.com"):
        ok, _ = verify_csrf_headers(
            method="DELETE",
            request_origin="https://kids.example.com",
            origin_header=bad_origin,
            referer_header=None,
            requested_with_header="fetch",
        )
        assert ok is False

    # Cross-origin Referer is rejected when Origin is absent
    ok, _ = verify_csrf_headers(
        method="PUT",
        request_origin="https://kids.example.com",
        origin_header=None,
        referer_header="https://evil.example.com/attack",
        requested_with_header="fetch",
    )
    assert ok is False

    assert is_secure_request("http", "https, http") is True
    assert extract_client_ip("127.0.0.1", "198.51.100.1, 203.0.113.9") == "203.0.113.9"


def test_env_runtime_config_and_quota_guard_and_budget_sanitization() -> None:
    fallback_cfg = load_auth_runtime_config({"FAMILY_ACCESS_CODE": "legacy-code"})
    assert fallback_cfg.registration_invite_code == "legacy-code"
    assert fallback_cfg.session_ttl_days == 90

    cfg = load_auth_runtime_config(
        {
            "FAMILY_ACCESS_CODE": "legacy-code",
            "REGISTRATION_INVITE_CODE": "new-invite",
            "SESSION_TTL_DAYS": "30",
            "USER_DAILY_BUDGET_USD": "0.5",
            "USER_DAILY_AI_CALL_LIMIT": "10",
            "USER_DAILY_IMAGE_LIMIT": "2",
        }
    )
    assert cfg.registration_invite_code == "new-invite"
    assert cfg.session_ttl_days == 30
    policy = cfg.to_quota_policy()

    usage = UserDailyQuota(
        user_id="usr_member",
        usage_date="2026-12-10",
        ai_calls=2,
        image_calls=2,
        estimated_cost_usd=0.2,
    )
    img_res = evaluate_user_quota(usage, policy, kind="image")
    assert img_res.allowed is False
    assert img_res.reason == "daily_image_limit_exceeded"
    assert img_res.retry_after_seconds > 0

    call_res = evaluate_user_quota(
        usage.model_copy(update={"ai_calls": 10, "image_calls": 0}), policy, kind="llm"
    )
    assert call_res.allowed is False
    assert call_res.reason == "daily_ai_call_limit_exceeded"

    budget_res = evaluate_user_quota(
        usage.model_copy(update={"ai_calls": 3, "image_calls": 0, "estimated_cost_usd": 0.5}),
        policy,
        kind="llm",
    )
    assert budget_res.allowed is False
    assert budget_res.reason == "daily_budget_exceeded"

    unlimited_res = evaluate_user_quota(
        usage.model_copy(update={"ai_calls": 999, "image_calls": 999, "estimated_cost_usd": 99.0}),
        UserQuotaPolicy(daily_budget_usd=0.0, daily_ai_call_limit=0, daily_image_limit=0),
        kind="image",
    )
    assert unlimited_res.allowed is True

    global_budget = BudgetSummary(
        configured_slots=[
            MaskedSlotSummary(
                slot_label="slot-1",
                masked_key="sk-ab...9999",
                base_url="https://api.openai.com/v1",
                active=True,
            )
        ],
        total_cost_usd=12.34,
        budget_limit_usd=50.0,
        over_budget=False,
        call_count=500,
        ai_live=True,
    )
    admin = Principal(user_id="usr_admin", username="admin", display_name="Admin", role="admin")
    member = Principal(user_id="usr_member", username="mom", display_name="Mom", role="member")

    admin_view = sanitize_budget_summary_for_principal(global_budget, principal=admin)
    assert len(admin_view.configured_slots) == 1
    assert admin_view.total_cost_usd == 12.34

    member_quota = UserDailyQuota(
        user_id="usr_member",
        usage_date="2026-12-10",
        ai_calls=4,
        estimated_cost_usd=0.15,
        budget_limit_usd=1.0,
        ai_call_limit=60,
        image_limit=12,
    )
    member_view = sanitize_budget_summary_for_principal(
        global_budget, principal=member, user_quota=member_quota
    )
    assert member_view.configured_slots == []
    assert member_view.total_cost_usd == 0.15
    assert member_view.budget_limit_usd == 1.0
    assert member_view.call_count == 4
    assert member_view.ai_live is True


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


def test_orchestrator_sessions_isolated_by_user_id_and_eviction(tmp_path: Path) -> None:
    repo = SQLiteLearnerRepository(tmp_path / "orch.db")
    alice_child = repo.create_child(
        "usr_alice", display_name="Alice child", age_years=6, mode="explorer"
    )
    bob_child = repo.create_child("usr_bob", display_name="Bob child", age_years=6, mode="explorer")
    orch = LearningSessionOrchestrator(repo=repo, gateway=DeterministicMockAdapter())

    sess_a = orch.start_mission(alice_child.id, track="math", user_id="usr_alice")
    sess_b = orch.start_mission(bob_child.id, track="math", user_id="usr_bob")

    # Cross-user submit & heartbeat must fail with KeyError
    with pytest.raises(KeyError):
        orch.submit_step(sess_a.session_id, sess_a.steps[0].step_id, "1", user_id="usr_bob")
    with pytest.raises(KeyError):
        orch.record_heartbeat(sess_a.session_id, alice_child.id, 15, user_id="usr_bob")

    # Owner can submit and heartbeat normally
    hb = orch.record_heartbeat(sess_a.session_id, alice_child.id, 15, user_id="usr_alice")
    assert hb.elapsed_seconds >= 15

    # Per-user eviction: Alice creating 10 sessions must not evict Bob's session
    for _ in range(10):
        orch.start_mission(alice_child.id, track="math", user_id="usr_alice")
    bob_hb = orch.record_heartbeat(sess_b.session_id, bob_child.id, 10, user_id="usr_bob")
    assert bob_hb.elapsed_seconds == 10
    assert repo.get_session_stats("usr_alice", alice_child.id).elapsed_seconds == 15
    assert orch.clear_user_sessions("usr_bob") == 1


def test_artwork_user_isolation_legacy_fallback_and_traversal_defense(tmp_path: Path) -> None:
    drawings = tmp_path / "drawings"
    drawings.mkdir()
    outside = tmp_path / "secret.txt"
    outside.write_text("top-secret", encoding="utf-8")

    # Save under user_a and verify user_b cannot resolve it
    saved_path, api_url = save_user_drawing_file(
        drawings, user_id="usr_alice", filename="stk-1.webp", content=b"alice-img"
    )
    assert saved_path == (drawings / "usr_alice" / "stk-1.webp").resolve()
    assert api_url == "/api/drawings/stk-1.webp"
    assert (
        resolve_user_drawing_path(drawings, user_id="usr_alice", filename="stk-1.webp")
        == saved_path
    )
    assert resolve_user_drawing_path(drawings, user_id="usr_bob", filename="stk-1.webp") is None

    # Legacy root file is readable ONLY when allow_legacy_root_fallback=True
    legacy_file = drawings / "old-book-p1.webp"
    legacy_file.write_bytes(b"legacy-img")
    assert (
        resolve_user_drawing_path(
            drawings,
            user_id="usr_bob",
            filename="old-book-p1.webp",
            allow_legacy_root_fallback=False,
        )
        is None
    )
    assert (
        resolve_user_drawing_path(
            drawings,
            user_id="usr_admin",
            filename="old-book-p1.webp",
            allow_legacy_root_fallback=True,
        )
        == legacy_file.resolve()
    )

    # Path traversal and symlink escape are strictly blocked
    for bad_name in ("../secret.txt", "sub/a.webp", "..", ".hidden", "a\\b.webp"):
        with pytest.raises(ValueError):
            save_user_drawing_file(drawings, user_id="usr_alice", filename=bad_name, content=b"x")
        with pytest.raises(ValueError):
            resolve_user_drawing_path(drawings, user_id="usr_alice", filename=bad_name)
    for bad_uid in ("../other", "a/b", ".dot", "usr.dot"):
        with pytest.raises(ValueError):
            save_user_drawing_file(drawings, user_id=bad_uid, filename="ok.webp", content=b"x")

    escape_link = drawings / "usr_alice" / "escape.webp"
    escape_link.symlink_to(outside)
    assert resolve_user_drawing_path(drawings, user_id="usr_alice", filename="escape.webp") is None

    # Non-owner delete cannot remove Alice's file or legacy root file
    remove_owned_drawing_file(drawings, "/api/drawings/stk-1.webp", user_id="usr_bob")
    assert saved_path.is_file()
    remove_owned_drawing_file(drawings, "/api/drawings/old-book-p1.webp", user_id="usr_bob")
    assert legacy_file.is_file()
    remove_owned_drawing_file(drawings, "/api/drawings/../secret.txt", user_id="usr_alice")
    assert outside.is_file()

    # Owner delete removes own file cleanly
    remove_owned_drawing_file(drawings, "/api/drawings/stk-1.webp", user_id="usr_alice")
    assert not saved_path.exists()

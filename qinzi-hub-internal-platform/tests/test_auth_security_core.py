"""Unit tests for Phase 1 auth domain, password hashing, session/CSRF, quota, and isolation."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

import pytest
from pydantic import ValidationError
from qinzi_hub.domain.auth import (
    LEGACY_USER_ID,
    InviteCode,
    User,
    generate_child_id,
    generate_invite_id,
    generate_session_id,
    generate_user_id,
)
from qinzi_hub.safety.password import (
    hash_password,
    validate_password,
    validate_username,
    verify_password,
)
from qinzi_hub.safety.session_auth import (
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

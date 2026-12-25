"""Tests for SQLite-backed rate limiting, daily budget hydration, and restart persistence."""

from __future__ import annotations

from datetime import date, timedelta
from pathlib import Path

from early_learning.api.app import create_app
from fastapi.testclient import TestClient
from qinzi_hub.gateway.env_slots import AuthRuntimeConfig, KeySlot
from qinzi_hub.gateway.llm_gateway import OpenAIAdapter
from qinzi_hub.repository.ai_usage_repo import AiUsageRepository
from qinzi_hub.repository.ai_usage_summary import get_global_daily_spend
from qinzi_hub.repository.auth_repo import AuthRepository
from qinzi_hub.repository.parent_settings import ParentSettingsRepository
from qinzi_hub.repository.sqlite_conn import open_sqlite_connection
from qinzi_hub.safety.password import hash_password
from qinzi_hub.safety.rate_limit_store import SQLiteDualDimensionRateLimiter
from qinzi_hub.safety.session_auth import (
    SESSION_COOKIE_NAME,
    format_utc_iso,
    generate_session_token,
    hash_session_token,
    utc_now,
)
from qinzi_hub.time_utils import app_today


def test_sqlite_rate_limiter_persists_across_restart_isolates_scope_and_expires(
    tmp_path: Path,
) -> None:
    db_path = tmp_path / "ratelimit.db"
    base_ts = 1_700_000_000.0

    pin_limiter = SQLiteDualDimensionRateLimiter(
        db_path, scope="pin", ip_max_attempts=4, username_max_attempts=2, window_seconds=60.0
    )
    auth_limiter = SQLiteDualDimensionRateLimiter(
        db_path, scope="auth", ip_max_attempts=4, username_max_attempts=2, window_seconds=60.0
    )

    pin_limiter.record_failure("10.0.0.1", "usr_a", now=base_ts)
    pin_limiter.record_failure("10.0.0.1", "usr_a", now=base_ts + 1.0)
    allowed, retry = pin_limiter.check("10.0.0.1", "usr_a", now=base_ts + 2.0)
    assert allowed is False and retry > 0

    # Scope isolation: auth limiter with same IP + user is completely unaffected
    auth_ok, auth_retry = auth_limiter.check("10.0.0.1", "usr_a", now=base_ts + 2.0)
    assert auth_ok is True and auth_retry == 0

    # Simulate restart by constructing a brand-new instance against the same SQLite DB
    restarted_pin = SQLiteDualDimensionRateLimiter(
        db_path, scope="pin", ip_max_attempts=4, username_max_attempts=2, window_seconds=60.0
    )
    assert restarted_pin.is_limited("10.0.0.1", "usr_a", now=base_ts + 3.0) is True

    # Success clears user bucket while preserving IP bucket
    restarted_pin.record_success("10.0.0.1", "usr_a")
    assert restarted_pin.is_limited("10.0.0.1", "usr_a", now=base_ts + 4.0) is False

    # Fill IP bucket to threshold, then advance past window -> auto-allows & prunes old rows
    restarted_pin.record_failure("10.0.0.1", "usr_b", now=base_ts + 5.0)
    restarted_pin.record_failure("10.0.0.1", "usr_c", now=base_ts + 6.0)
    assert restarted_pin.is_limited("10.0.0.1", "usr_d", now=base_ts + 7.0) is True
    assert restarted_pin.is_limited("10.0.0.1", "usr_d", now=base_ts + 120.0) is False

    # Recording a fresh attempt after expiry prunes stale entries from SQLite
    restarted_pin.record_failure("10.0.0.1", "usr_d", now=base_ts + 121.0)
    with open_sqlite_connection(db_path) as conn:
        ip_count = conn.execute(
            "SELECT COUNT(*) FROM rate_limit_attempts WHERE bucket_key = 'pin:ip:10.0.0.1'"
        ).fetchone()[0]
        assert ip_count == 1


def test_global_daily_spend_and_gateway_hydration_idempotent_and_rollover(
    tmp_path: Path, monkeypatch
) -> None:
    db_path = tmp_path / "budget.db"
    usage = AiUsageRepository(db_path)
    today = app_today()
    yesterday = today - timedelta(days=1)

    usage.record_usage("usr_1", kind="llm", calls=3, estimated_cost_usd=0.60, on_date=today)
    usage.record_usage("usr_2", kind="image", calls=2, images=2, estimated_cost_usd=0.55, on_date=today)
    usage.record_usage("usr_1", kind="llm", calls=9, estimated_cost_usd=9.99, on_date=yesterday)

    spend_usd, image_calls = get_global_daily_spend(db_path, on_date=today)
    assert spend_usd == 1.15
    assert image_calls == 2

    adapter = OpenAIAdapter(
        slots=[KeySlot(slot_label="PRIMARY", api_key="placeholder", base_url="https://api.example.test/v1")],
        daily_budget_usd=1.00,
    )
    assert adapter.get_budget_summary().over_budget is False

    # Hydrate from DB -> triggers over_budget, and repeat call is idempotent (no doubling)
    adapter.hydrate_daily_usage(spend_usd, image_calls, on_date=today)
    adapter.hydrate_daily_usage(spend_usd, image_calls, on_date=today)
    summary = adapter.get_budget_summary()
    assert summary.total_cost_usd == 1.15
    assert summary.over_budget is True
    assert adapter._daily_images_created == 2

    # Rollover to next calendar day resets tracker automatically
    tomorrow: date = today + timedelta(days=1)
    monkeypatch.setattr("qinzi_hub.gateway.llm_gateway.app_today", lambda: tomorrow)
    rolled = adapter.get_budget_summary()
    assert rolled.total_cost_usd == 0.0
    assert rolled.over_budget is False
    assert adapter._daily_images_created == 0


def test_create_app_lifespan_hydrates_budget_and_persists_pin_rate_limit(tmp_path: Path) -> None:
    db_path = tmp_path / "integration.db"
    today = app_today()
    usage = AiUsageRepository(db_path)
    usage.record_usage("usr_seed", kind="image", calls=1, images=3, estimated_cost_usd=1.25, on_date=today)

    auth_repo = AuthRepository(db_path)
    user = auth_repo.register_user(
        username="pin_persist_tester",
        display_name="家长测试",
        password_hash=hash_password("StrongPass123!"),
        invite_code=None,
        env_invite_code="",
        allow_local_bootstrap=True,
    )
    ParentSettingsRepository(db_path).update_pin(user.id, new_pin="2468")
    raw_token = generate_session_token()
    auth_repo.create_session(
        user_id=user.id,
        token_hash=hash_session_token(raw_token),
        expires_at=format_utc_iso(utc_now() + timedelta(days=30)),
        user_agent="pytest",
        ip_address="127.0.0.1",
    )

    config = AuthRuntimeConfig(registration_invite_code="INVITE123")
    gateway = OpenAIAdapter(
        slots=[KeySlot(slot_label="PRIMARY", api_key="placeholder", base_url="https://api.example.test/v1")],
        daily_budget_usd=1.00,
    )
    app1 = create_app(db_path=db_path, gateway=gateway, auth_config=config)
    with TestClient(app1, headers={"X-Requested-With": "fetch", "Origin": "http://testserver"}) as client1:
        # 1. Lifespan hydrated the gateway daily budget from ai_usage_daily
        assert gateway.get_budget_summary().total_cost_usd == 1.25
        assert gateway.get_budget_summary().over_budget is True

        # 2. Exhaust 5 failed PIN attempts on app1
        client1.cookies.set(SESSION_COOKIE_NAME, raw_token)
        for _ in range(5):
            res = client1.post("/api/parent/pin/verify", json={"pin": "0000"})
            assert res.status_code == 200
            assert res.json()["verified"] is False

    # 3. Recreate app2 (simulating container restart) -> 6th attempt is immediately rate-limited (429)
    app2 = create_app(db_path=db_path, gateway=gateway, auth_config=config)
    with TestClient(app2, headers={"X-Requested-With": "fetch", "Origin": "http://testserver"}) as client2:
        client2.cookies.set(SESSION_COOKIE_NAME, raw_token)
        blocked = client2.post("/api/parent/pin/verify", json={"pin": "2468"})
        assert blocked.status_code == 429

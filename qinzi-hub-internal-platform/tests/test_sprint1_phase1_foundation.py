"""Comprehensive tests for Sprint 1 Phase 1 foundation extensions in qinzi_hub & auth_deps."""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Annotated

import pytest
from early_learning.api.auth_deps import AuthContext, install_auth_context, require_principal
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
from pydantic import ValidationError
from qinzi_hub.domain.admin import AdminUserSummary, QuotaOverrideInput
from qinzi_hub.domain.auth import AuthSession, Principal, UserDailyQuota, UserQuotaPolicy
from qinzi_hub.domain.models import (
    ChildProfile,
    IllustratedStorybook,
    IllustratedStoryPage,
    ParentReport,
)
from qinzi_hub.gateway.tts_cache import CachedTTSService, tts_cache_key
from qinzi_hub.repository.ai_usage_repo import AiUsageRepository
from qinzi_hub.repository.auth_repo import AuthRepository
from qinzi_hub.repository.sqlite_conn import open_sqlite_connection
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.repository.storybook_store import StorybookRepository
from qinzi_hub.safety.quota import QUOTA_OVERRIDE_SETTING_KEY
from qinzi_hub.safety.session_auth import (
    SESSION_COOKIE_NAME,
    format_utc_iso,
    generate_session_token,
    hash_session_token,
    utc_now,
)


def _register(auth: AuthRepository, username: str, *, env_code: str = "INV-1"):
    return auth.register_user(
        username=username,
        display_name=username,
        password_hash="scrypt-placeholder",
        invite_code=env_code,
        env_invite_code=env_code,
    )


def test_admin_domain_models_and_storybook_partial_reason(tmp_path: Path) -> None:
    with pytest.raises(ValidationError):
        QuotaOverrideInput(
            daily_budget_usd=float("nan"), daily_ai_call_limit=10, daily_image_limit=2
        )
    valid_override = QuotaOverrideInput(
        daily_budget_usd=2.5, daily_ai_call_limit=120, daily_image_limit=24
    )
    assert valid_override.to_policy() == UserQuotaPolicy(
        daily_budget_usd=2.5, daily_ai_call_limit=120, daily_image_limit=24
    )

    session = AuthSession(
        id="ses_abc123",
        user_id="usr_1",
        token_hash="secret-hash",
        created_at="2026-12-01T00:00:00Z",
        expires_at="2027-03-01T00:00:00Z",
        last_seen_at="2026-12-10T01:00:00Z",
        user_agent="Safari",
        ip_address="127.0.0.1",
    )
    info = session.to_info(current_session_id="ses_abc123")
    assert info.is_current is True
    assert "token_hash" not in info.model_dump()

    child = ChildProfile(
        id="ch_1", display_name="乐乐", age_years=5, mode="explorer", avatar_emoji="🌟"
    )
    assert child.daily_limit_seconds == 0

    db = tmp_path / "books.db"
    repo = SQLiteLearnerRepository(db)
    saved_child = repo.create_child("usr_1", display_name="乐乐", age_years=5, mode="explorer")
    assert saved_child.daily_limit_seconds == 0
    store = StorybookRepository(db)
    book = IllustratedStorybook(
        id="book_1",
        child_id=saved_child.id,
        title_en="Cat",
        title_zh="小猫",
        protagonist="cat",
        theme="friend",
        status="illustrating",
        pages=[
            IllustratedStoryPage(
                page_number=1, english_text="Hi cat", chinese_caption="你好小猫", image_url=None
            )
        ],
        created_at="2026-12-10T00:00:00Z",
    )
    assert book.partial_reason == ""
    store.save_book("usr_1", book)
    partial = store.finish_illustrating(
        "usr_1", saved_child.id, book.id, partial_reason="今日 AI 生图额度已达上限"
    )
    assert partial is not None and partial.status == "partial"
    assert partial.partial_reason == "今日 AI 生图额度已达上限"
    resumed = store.mark_illustrating("usr_1", saved_child.id, book.id)
    assert resumed is not None and resumed.status == "illustrating" and resumed.partial_reason == ""
    done, _ = store.set_page_image("usr_1", saved_child.id, book.id, 1, "/api/drawings/p1.webp")
    assert done.status == "ready" and done.partial_reason == ""


def test_auth_self_service_sessions_and_admin_governance(tmp_path: Path) -> None:
    auth = AuthRepository(tmp_path / "auth.db")
    admin = _register(auth, "admin")
    member = _register(auth, "member")

    updated = auth.update_display_name(member.id, "  果果妈妈  ")
    assert updated.display_name == "果果妈妈"
    with pytest.raises(ValueError):
        auth.update_display_name(member.id, "   ")
    with pytest.raises(KeyError):
        auth.update_display_name("usr_missing", "Valid")

    future = format_utc_iso(utc_now() + timedelta(days=30))
    past = format_utc_iso(utc_now() - timedelta(minutes=5))
    s1 = auth.create_session(
        user_id=member.id, token_hash=hash_session_token("t1"), expires_at=future
    )
    s2 = auth.create_session(
        user_id=member.id, token_hash=hash_session_token("t2"), expires_at=future
    )
    s3 = auth.create_session(
        user_id=member.id, token_hash=hash_session_token("t3"), expires_at=future
    )
    auth.create_session(user_id=member.id, token_hash=hash_session_token("exp"), expires_at=past)
    admin_s = auth.create_session(
        user_id=admin.id, token_hash=hash_session_token("ta"), expires_at=future
    )

    later = format_utc_iso(utc_now() + timedelta(minutes=10))
    auth.touch_session_seen(s2.id, last_seen_at=later)
    active = auth.list_user_sessions(member.id)
    assert [s.id for s in active] == [s2.id, s3.id, s1.id]

    # Cross-user IDOR revocation must fail cleanly
    assert auth.revoke_session_by_id(admin.id, s1.id) is False
    assert auth.revoke_session_by_id(member.id, s1.id) is True
    assert auth.revoke_session_by_id(member.id, s1.id) is False

    # Change password keeps s2, revokes all other unrevoked sessions (s3 + expired session), does not affect admin_s
    revoked_count = auth.update_password(member.id, "new-hash-1", keep_session_id=s2.id)
    assert revoked_count == 2
    assert auth.resolve_session(hash_session_token("t2")) is not None
    assert auth.resolve_session(hash_session_token("t3")) is None
    assert auth.resolve_session(hash_session_token("ta")) is not None

    # Admin password reset (keep_session_id=None) revokes all member sessions
    assert auth.update_password(member.id, "new-hash-2", keep_session_id=None) == 1
    assert auth.list_user_sessions(member.id) == []

    # Revoke others & set_user_active(False) atomically revokes sessions
    s4 = auth.create_session(
        user_id=member.id, token_hash=hash_session_token("t4"), expires_at=future
    )
    s5 = auth.create_session(
        user_id=member.id, token_hash=hash_session_token("t5"), expires_at=future
    )
    assert auth.revoke_other_sessions(member.id, keep_session_id=s4.id) == 1
    assert [s.id for s in auth.list_user_sessions(member.id)] == [s4.id]
    assert s5.id != s4.id

    disabled = auth.set_user_active(member.id, is_active=False)
    assert disabled.is_active is False
    assert auth.list_user_sessions(member.id) == []
    assert auth.resolve_session(hash_session_token("t4")) is None
    reenabled = auth.set_user_active(member.id, is_active=True)
    assert reenabled.is_active is True
    assert [u.id for u in auth.list_users()] == [admin.id, member.id]
    assert auth.resolve_session(hash_session_token("ta"))[0].session_id == admin_s.id


def test_per_user_quota_overrides_and_daily_usage_aggregation(tmp_path: Path) -> None:
    db = tmp_path / "quota.db"
    auth = AuthRepository(db)
    usage = AiUsageRepository(db)
    admin = _register(auth, "admin")
    member = _register(auth, "member")

    default_policy = UserQuotaPolicy(
        daily_budget_usd=1.0, daily_ai_call_limit=60, daily_image_limit=12
    )
    custom_policy = UserQuotaPolicy(
        daily_budget_usd=3.5, daily_ai_call_limit=200, daily_image_limit=30
    )

    assert usage.get_user_quota_override(member.id) is None
    assert usage.resolve_user_quota_policy(member.id, default_policy=default_policy) == default_policy

    saved = usage.set_user_quota_override(member.id, custom_policy)
    assert saved == custom_policy
    assert usage.resolve_user_quota_policy(member.id, default_policy=default_policy) == custom_policy
    assert usage.list_user_quota_overrides() == {member.id: custom_policy}

    today = date(2026, 12, 10)
    usage.record_usage(member.id, kind="image", calls=1, images=1, estimated_cost_usd=0.03, on_date=today)
    all_usage = usage.list_daily_usage_all(default_policy=default_policy, on_date=today)
    assert set(all_usage) == {admin.id, member.id}
    assert all_usage[admin.id].ai_calls == 0
    assert all_usage[admin.id].budget_limit_usd == 1.0
    assert all_usage[member.id].image_calls == 1
    assert all_usage[member.id].budget_limit_usd == 3.5
    assert all_usage[member.id].image_limit == 30

    summary = AdminUserSummary.from_user(
        member, today_quota=all_usage[member.id], quota_override=custom_policy
    )
    assert "password_hash" not in summary.model_dump()
    assert summary.today_quota == all_usage[member.id]
    assert summary.quota_override == custom_policy

    # Clear override reverts to default
    assert usage.set_user_quota_override(member.id, None) is None
    assert usage.resolve_user_quota_policy(member.id, default_policy=default_policy) == default_policy

    # Malformed persisted JSON falls back safely without crashing
    with open_sqlite_connection(db) as conn:
        conn.execute(
            "INSERT OR REPLACE INTO user_settings (user_id, key, value, updated_at) VALUES (?, ?, ?, '')",
            (member.id, QUOTA_OVERRIDE_SETTING_KEY, "{bad-json"),
        )
    assert usage.get_user_quota_override(member.id) is None
    assert usage.resolve_user_quota_policy(member.id, default_policy=default_policy) == default_policy
    assert isinstance(all_usage[admin.id], UserDailyQuota)


def test_session_history_14_days_reports_and_default_unlimited_child(tmp_path: Path) -> None:
    repo = SQLiteLearnerRepository(tmp_path / "history.db")
    child = repo.create_child("alice", display_name="姐姐", age_years=6, mode="explorer")
    timed = repo.create_child(
        "alice", display_name="弟弟", age_years=4, mode="director", daily_limit_seconds=1200
    )
    assert child.daily_limit_seconds == 0
    assert timed.daily_limit_seconds == 1200

    anchor = date(2026, 12, 10)
    repo.add_elapsed_seconds("alice", child.id, 300, on_date=date(2026, 12, 8))
    repo.increment_completed_missions("alice", child.id, on_date=date(2026, 12, 8))
    repo.add_elapsed_seconds("alice", child.id, 600, on_date=anchor)
    repo.grant_bonus_seconds("alice", child.id, pin="1234", bonus_seconds=300, on_date=anchor)

    history = repo.list_session_history("alice", child.id, days=14, end_date=anchor)
    assert len(history) == 14
    assert history[0].session_date == date(2026, 11, 27)
    assert history[-1].session_date == anchor
    assert history[-1].elapsed_seconds == 600
    assert history[-1].bonus_seconds == 300
    assert history[-3].session_date == date(2026, 12, 8)
    assert history[-3].completed_missions == 1
    assert history[0].elapsed_seconds == 0

    for d in ("2026-12-08", "2026-12-10", "2026-12-09"):
        repo.save_report(
            "alice",
            ParentReport(
                child_id=child.id,
                report_date=d,
                summary_headline=f"Report {d}",
                strengths=["棒"],
                focus_points=["复习"],
                dinner_table_prompts=["聊聊"],
            ),
        )
    reports = repo.list_reports("alice", child.id, limit=2)
    assert [r.report_date for r in reports] == ["2026-12-10", "2026-12-09"]

    # Tenant isolation & bounds checks
    with pytest.raises(KeyError):
        repo.list_session_history("bob", child.id, days=14, end_date=anchor)
    with pytest.raises(KeyError):
        repo.list_reports("bob", child.id, limit=14)
    with pytest.raises(ValueError):
        repo.list_session_history("alice", child.id, days=0)
    with pytest.raises(ValueError):
        repo.list_reports("alice", child.id, limit=0)


def test_cached_tts_service_shared_readonly_fallback_and_isolation(tmp_path: Path) -> None:
    class CountingGateway:
        def __init__(self) -> None:
            self.calls: list[str] = []

        def speak(self, text: str, *, voice: str = "marin", speed: float = 1.0, style: str = "auto"):
            self.calls.append(text)
            return f"fresh:{text}".encode()

    gw = CountingGateway()
    user_dir = tmp_path / "tts" / "usr_a"
    shared_dir = tmp_path / "tts" / "_shared"
    shared_dir.mkdir(parents=True)

    shared_key = tts_cache_key("Good morning", voice="marin", speed=1.0, style="auto")
    (shared_dir / f"{shared_key}.mp3").write_bytes(b"shared-audio-bytes")

    # Symlink pointing outside shared_dir must be ignored
    outside_secret = tmp_path / "secret.mp3"
    outside_secret.write_bytes(b"secret")
    escape_key = tts_cache_key("Escape attempt", voice="marin", speed=1.0, style="auto")
    (shared_dir / f"{escape_key}.mp3").symlink_to(outside_secret)

    svc = CachedTTSService(gateway=gw, cache_dir=user_dir, shared_cache_dir=shared_dir)

    # 1. Shared cache hit: zero gateway calls, read-only (does not write into user_dir)
    res_shared = svc.speak_with_meta("Good morning")
    assert res_shared.audio == b"shared-audio-bytes"
    assert res_shared.from_cache is True
    assert res_shared.cache_source == "shared"
    assert gw.calls == []
    assert not (user_dir / f"{shared_key}.mp3").exists()

    # 2. User cache overrides shared cache when present
    (user_dir / f"{shared_key}.mp3").write_bytes(b"user-override-bytes")
    res_user = svc.speak_with_meta("Good morning")
    assert res_user.audio == b"user-override-bytes"
    assert res_user.from_cache is True
    assert res_user.cache_source == "user"
    assert gw.calls == []

    # 3. Cache miss writes ONLY to user_dir, never to shared_dir
    res_miss = svc.speak_with_meta("Private story sentence")
    assert res_miss.audio == b"fresh:Private story sentence"
    assert res_miss.from_cache is False
    assert res_miss.cache_source == "none"
    assert gw.calls == ["Private story sentence"]
    private_key = tts_cache_key("Private story sentence")
    assert (user_dir / f"{private_key}.mp3").is_file()
    assert not (shared_dir / f"{private_key}.mp3").exists()

    # 4. Outside symlink is blocked -> falls back to gateway instead of leaking outside file
    res_escape = svc.speak_with_meta("Escape attempt")
    assert res_escape.audio == b"fresh:Escape attempt"
    assert res_escape.from_cache is False


def test_auth_deps_exposes_session_id_and_throttles_last_seen() -> None:
    class StubStore:
        def __init__(self, *, support_touch: bool = True) -> None:
            self.records: dict[str, tuple[Principal, AuthSession]] = {}
            self.renewed: list[str] = []
            self.touched: list[tuple[str, str]] = []
            if support_touch:
                self.touch_session_seen = self._touch  # type: ignore[method-assign]

        def resolve_session(self, token_hash: str) -> tuple[Principal, AuthSession] | None:
            return self.records.get(token_hash)

        def renew_session(self, session_id: str, *, new_expires_at: str, last_seen_at: str) -> None:
            self.renewed.append(session_id)

        def _touch(self, session_id: str, *, last_seen_at: str) -> None:
            self.touched.append((session_id, last_seen_at))

    now = datetime.now(UTC)
    recent_tok = generate_session_token()
    stale_tok = generate_session_token()
    renew_tok = generate_session_token()

    store = StubStore(support_touch=True)
    # Intentionally omit session_id on Principal to verify auth_deps fills it from session.id
    store.records[hash_session_token(recent_tok)] = (
        Principal(user_id="usr_1", username="u1", display_name="U1"),
        AuthSession(
            id="ses_recent",
            user_id="usr_1",
            token_hash=hash_session_token(recent_tok),
            created_at=format_utc_iso(now - timedelta(hours=1)),
            expires_at=format_utc_iso(now + timedelta(days=89)),
            last_seen_at=format_utc_iso(now - timedelta(minutes=5)),
        ),
    )
    store.records[hash_session_token(stale_tok)] = (
        Principal(user_id="usr_1", username="u1", display_name="U1"),
        AuthSession(
            id="ses_stale",
            user_id="usr_1",
            token_hash=hash_session_token(stale_tok),
            created_at=format_utc_iso(now - timedelta(days=2)),
            expires_at=format_utc_iso(now + timedelta(days=88)),
            last_seen_at=format_utc_iso(now - timedelta(minutes=20)),
        ),
    )
    store.records[hash_session_token(renew_tok)] = (
        Principal(user_id="usr_1", username="u1", display_name="U1"),
        AuthSession(
            id="ses_renew",
            user_id="usr_1",
            token_hash=hash_session_token(renew_tok),
            created_at=format_utc_iso(now - timedelta(days=60)),
            expires_at=format_utc_iso(now + timedelta(days=20)),
            last_seen_at=format_utc_iso(now - timedelta(hours=2)),
        ),
    )

    app = FastAPI()
    install_auth_context(app, AuthContext(session_store=store, session_ttl_days=90))

    @app.get("/whoami")
    def whoami(principal: Annotated[Principal, Depends(require_principal)]):
        return {"user_id": principal.user_id, "session_id": principal.session_id}

    client = TestClient(app)

    # Recent (< 15 min): session_id exposed, NOT touched
    client.cookies.set(SESSION_COOKIE_NAME, recent_tok)
    r1 = client.get("/whoami")
    assert r1.status_code == 200 and r1.json()["session_id"] == "ses_recent"
    assert store.touched == []

    # Stale (>= 15 min): session_id exposed, touched once
    client.cookies.set(SESSION_COOKIE_NAME, stale_tok)
    r2 = client.get("/whoami")
    assert r2.status_code == 200 and r2.json()["session_id"] == "ses_stale"
    assert len(store.touched) == 1 and store.touched[0][0] == "ses_stale"

    # Sliding renewal window: renew_session called, touch_session_seen NOT duplicated
    client.cookies.set(SESSION_COOKIE_NAME, renew_tok)
    r3 = client.get("/whoami")
    assert r3.status_code == 200 and r3.json()["session_id"] == "ses_renew"
    assert store.renewed == ["ses_renew"]
    assert len(store.touched) == 1

    # Legacy stub without touch_session_seen still works cleanly
    legacy_store = StubStore(support_touch=False)
    legacy_store.records[hash_session_token(stale_tok)] = store.records[
        hash_session_token(stale_tok)
    ]
    install_auth_context(app, AuthContext(session_store=legacy_store, session_ttl_days=90))
    client.cookies.clear()
    client.cookies.set(SESSION_COOKIE_NAME, stale_tok)
    r4 = client.get("/whoami")
    assert r4.status_code == 200 and r4.json()["session_id"] == "ses_stale"

"""Real SQLite migration, atomic registration, session and tenant repository regressions."""

from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path

import pytest
from qinzi_hub.domain.auth import UserQuotaPolicy
from qinzi_hub.domain.models import (
    EarnedSticker,
    IllustratedStorybook,
    IllustratedStoryPage,
    LearningAttempt,
)
from qinzi_hub.repository.ai_usage_repo import AiUsageRepository
from qinzi_hub.repository.auth_repo import AuthRepository
from qinzi_hub.repository.schema import SCHEMA_SQL, TENANT_TABLES, initialize_database
from qinzi_hub.repository.sqlite_conn import open_sqlite_connection
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.repository.storybook_store import StorybookRepository
from qinzi_hub.safety.quota import QuotaExceededError
from qinzi_hub.safety.session_auth import format_utc_iso, hash_session_token, utc_now


def register(auth, username, invite=None, env=""):
    return auth.register_user(
        username=username,
        display_name=username,
        password_hash="test-hash",
        invite_code=invite,
        env_invite_code=env,
    )


def test_legacy_schema_migration_claim_is_atomic_and_idempotent(tmp_path: Path):
    db = tmp_path / "old.db"
    # Reconstruct the pre-Phase-2 schema with every historical business table.
    legacy_sql = SCHEMA_SQL.replace(
        "    user_id TEXT NOT NULL DEFAULT 'legacy_owner',\n", ""
    ).replace("    created_at TEXT NOT NULL DEFAULT '',\n", "")
    with open_sqlite_connection(db) as conn:
        conn.executescript(legacy_sql)
        conn.execute("INSERT INTO settings VALUES ('parent_pin','5678')")
        conn.execute("""INSERT INTO children VALUES
            ('sister','姐姐',6,'explorer','🌟','[]','M0','E0',900)""")
        conn.execute(
            "INSERT INTO mastery(child_id,domain,skill_id) VALUES ('sister','math','count')"
        )
        conn.execute(
            "INSERT INTO daily_sessions(child_id,session_date) VALUES ('sister','2026-12-10')"
        )
        conn.execute("""INSERT INTO stickers
            (id,child_id,english_phrase,icon_key,color_hex,created_at) VALUES ('old-stk','sister','a cat','cat','#fff','old')""")
        conn.execute("INSERT INTO parent_reports VALUES ('sister','2026-12-10','{}')")
        conn.execute("INSERT INTO storybooks VALUES ('old-book','sister','old','{}')")
        initialize_database(conn)
    auth = AuthRepository(db)
    with pytest.raises(PermissionError):
        register(auth, "alice", env="ENV-CODE")
    assert auth.count_users() == 0
    with open_sqlite_connection(db) as conn:
        assert conn.execute("SELECT user_id FROM children").fetchone()[0] == "legacy_owner"
    alice = register(auth, "Alice", invite="env-code", env="ENV-CODE")
    bob = register(auth, "bob", invite="ENV-CODE", env="ENV-CODE")
    assert alice.role == "admin" and bob.role == "member"
    assert SQLiteLearnerRepository(db).list_children(bob.id) == []
    for _ in range(2):
        with open_sqlite_connection(db) as conn:
            initialize_database(conn)
            for table in (*TENANT_TABLES, "user_settings"):
                assert (
                    conn.execute(f"SELECT DISTINCT user_id FROM {table}").fetchall()[0][0]
                    == alice.id
                )
            assert (
                conn.execute(
                    "SELECT value FROM user_settings WHERE user_id=? AND key='parent_pin'",
                    (alice.id,),
                ).fetchone()[0]
                == "5678"
            )
    assert auth.get_legacy_owner_user_id() == alice.id
    repo = SQLiteLearnerRepository(db)
    assert repo.grant_bonus_seconds(alice.id, "sister", pin="5678")
    with pytest.raises(KeyError):
        repo.grant_bonus_seconds(bob.id, "sister", pin="5678")


def test_registration_and_single_use_invite_are_serialized(tmp_path: Path):
    auth = AuthRepository(tmp_path / "race.db")

    def attempt(username):
        try:
            return register(auth, username)
        except PermissionError:
            return None

    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(attempt, [f"user{i}" for i in range(8)]))
    users = [user for user in results if user]
    assert len(users) == 1 and users[0].role == "admin"
    invite = auth.create_invite(created_by=users[0].id, code="ONE-USE")

    def consume(username):
        try:
            return register(auth, username, invite="one-use")
        except PermissionError:
            return None

    with ThreadPoolExecutor(max_workers=8) as pool:
        assert (
            sum(user is not None for user in pool.map(consume, [f"member{i}" for i in range(8)]))
            == 1
        )
    assert auth.list_invites()[0].used_count == 1
    assert auth.revoke_invite(invite.id) and auth.revoke_invite(invite.id)
    assert not auth.revoke_invite("missing")
    expired = auth.create_invite(
        created_by=users[0].id, expires_at=format_utc_iso(utc_now() - timedelta(days=1))
    )
    with pytest.raises(PermissionError):
        register(auth, "expired", expired.code)
    with pytest.raises(FileExistsError):
        auth.create_invite(created_by=users[0].id, code="one-use")
    reusable = auth.create_invite(created_by=users[0].id, code="REUSABLE", max_uses=2)
    with pytest.raises(FileExistsError):
        register(auth, users[0].username, reusable.code)
    assert next(i for i in auth.list_invites() if i.id == reusable.id).used_count == 0


def test_session_expiry_renewal_revocation_and_disabled_account(tmp_path: Path):
    db = tmp_path / "sessions.db"
    auth = AuthRepository(db)
    user = register(auth, "alice")
    token_hash = hash_session_token("raw-secret")
    session = auth.create_session(
        user_id=user.id,
        token_hash=token_hash,
        expires_at=format_utc_iso(utc_now() + timedelta(days=1)),
    )
    principal, resolved = auth.resolve_session(token_hash)
    assert principal.is_legacy_owner and resolved.id == session.id
    expiry = format_utc_iso(utc_now() + timedelta(days=90))
    auth.renew_session(session.id, new_expires_at=expiry, last_seen_at=format_utc_iso(utc_now()))
    assert auth.resolve_session(token_hash)[1].expires_at == expiry
    with open_sqlite_connection(db) as conn:
        assert conn.execute("SELECT token_hash FROM auth_sessions").fetchone()[0] != "raw-secret"
        conn.execute("UPDATE users SET is_active=0 WHERE id=?", (user.id,))
    assert auth.resolve_session(token_hash) is None
    with open_sqlite_connection(db) as conn:
        conn.execute("UPDATE users SET is_active=1 WHERE id=?", (user.id,))
    assert auth.revoke_user_sessions(user.id) == 1
    assert auth.resolve_session(token_hash) is None
    assert not auth.revoke_session_by_token_hash(token_hash)
    expired = auth.create_session(
        user_id=user.id,
        token_hash=hash_session_token("expired"),
        expires_at=format_utc_iso(utc_now() - timedelta(seconds=1)),
    )
    assert expired.is_revoked is False and auth.resolve_session(expired.token_hash) is None


def test_repository_all_operations_bind_owner_and_cascade(tmp_path: Path):
    db = tmp_path / "business.db"
    repo = SQLiteLearnerRepository(db)
    child = repo.create_child("alice", display_name="Alice child", age_years=5.5, mode="explorer")
    bob = repo.create_child("bob", display_name="Bob child", age_years=3, mode="director")
    attempt = LearningAttempt(child_id=child.id, domain="math", skill_id="count", correct=True)
    repo.record_attempt("alice", attempt)
    repo.record_word_listen("alice", child.id, "cat")
    repo.add_elapsed_seconds("alice", child.id, 15)
    repo.increment_completed_missions("alice", child.id)
    sticker = EarnedSticker(
        id="sticker",
        child_id=child.id,
        english_phrase="cat",
        icon_key="cat",
        color_hex="#fff",
        created_at="now",
        image_url="/api/drawings/sticker.webp",
    )
    repo.save_sticker("alice", sticker)
    store = StorybookRepository(db)
    book = IllustratedStorybook(
        id="book",
        child_id=child.id,
        title_en="Cat",
        title_zh="猫",
        protagonist="cat",
        theme="cat",
        pages=[
            IllustratedStoryPage(
                page_number=1,
                english_text="Cat",
                chinese_caption="猫",
                image_url="/api/drawings/book.webp",
            )
        ],
        created_at="now",
    )
    store.save_book("alice", book)
    for action in [
        lambda: repo.get_child("bob", child.id),
        lambda: repo.update_child_preferences("bob", child.id, display_name="stolen"),
        lambda: repo.delete_child("bob", child.id),
        lambda: repo.record_attempt("bob", attempt),
        lambda: repo.record_word_listen("bob", child.id, "cat"),
        lambda: repo.save_sticker("bob", sticker),
        lambda: repo.delete_sticker("bob", child.id, "sticker"),
        lambda: repo.add_elapsed_seconds("bob", child.id, 10),
        lambda: repo.list_mastery("bob", child.id),
        lambda: repo.list_stickers("bob", child.id),
        lambda: repo.get_latest_report("bob", child.id),
        lambda: store.save_book("bob", book),
    ]:
        with pytest.raises(KeyError):
            action()
    assert store.get_book("bob", child.id, book.id) is None
    assert store.delete_book("bob", child.id, book.id) is None
    with pytest.raises(KeyError):
        store.set_page_image("bob", child.id, book.id, 1, "stolen")
    assert store.finish_illustrating("bob", child.id, book.id) is None
    assert store.list_books("bob", child.id) == []
    assert set(repo.delete_child("alice", child.id)) == {
        "/api/drawings/sticker.webp",
        "/api/drawings/book.webp",
    }
    with open_sqlite_connection(db) as conn:
        for table in TENANT_TABLES:
            assert (
                conn.execute(f"SELECT COUNT(*) FROM {table} WHERE user_id = 'alice'").fetchone()[0]
                == 0
            )
    assert repo.get_child("bob", bob.id) == bob


def test_daily_usage_policy_and_atomic_quota_reservation(tmp_path: Path):
    usage = AiUsageRepository(tmp_path / "usage.db")
    policy = UserQuotaPolicy(daily_ai_call_limit=3, daily_image_limit=1)
    usage.record_usage("alice", kind="tts", calls=1, on_date=date(2020, 1, 1))

    def reserve(_):
        try:
            usage.reserve("alice", policy=policy, kind="llm")
            return True
        except QuotaExceededError:
            return False

    with ThreadPoolExecutor(max_workers=8) as pool:
        assert sum(pool.map(reserve, range(12))) == 3
    assert usage.get_daily_usage("alice", policy=policy).ai_calls == 3
    assert usage.get_daily_usage("bob", policy=policy).ai_calls == 0
    assert usage.get_daily_usage("alice", policy=policy, on_date=date(2020, 1, 1)).tts_calls == 1
    assert not usage.check_quota("alice", policy=policy).allowed
    usage.record_usage("bob", kind="stt", calls=2, estimated_cost_usd=0.02)
    usage.record_usage("bob", kind="image", images=1, estimated_cost_usd=0.03)
    result = usage.get_daily_usage("bob", policy=policy)
    assert (result.ai_calls, result.stt_calls, result.image_calls) == (3, 2, 1)
    assert result.estimated_cost_usd == 0.05
    with pytest.raises(ValueError):
        usage.record_usage("alice", kind="llm", calls=-1)

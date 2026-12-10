"""Explicit authenticated fixtures for historical sibling business regression scenarios."""

from pathlib import Path

from early_learning.api.app import create_app as production_app
from fastapi.testclient import TestClient
from qinzi_hub.gateway.env_slots import AuthRuntimeConfig
from qinzi_hub.repository.sqlite_conn import open_sqlite_connection
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.repository.storybook_store import StorybookRepository
from qinzi_hub.safety.password import hash_password

TEST_USER_ID = "usr_000000000001"
TEST_USERNAME = "test_parent"
TEST_PASSWORD = "test-password-123"
_PASSWORD_HASH = hash_password(TEST_PASSWORD)


def seed_profiles(db_path: Path) -> None:
    """Fixture-only accounts and named children; production initialization stays empty."""
    with open_sqlite_connection(db_path) as conn:
        conn.execute(
            """INSERT OR IGNORE INTO users
            (id,username,display_name,password_hash,role,created_at,updated_at)
            VALUES (?, ?, '测试家长', ?, 'admin', '2026-12-10T00:00:00Z', '2026-12-10T00:00:00Z')""",
            (TEST_USER_ID, TEST_USERNAME, _PASSWORD_HASH),
        )
        conn.execute(
            "INSERT OR IGNORE INTO settings (key,value) VALUES ('legacy_owner_user_id',?)",
            (TEST_USER_ID,),
        )
        conn.executemany(
            """INSERT OR IGNORE INTO children
            (user_id,id,display_name,age_years,mode,avatar_emoji,interests_json,math_stage,english_stage,daily_limit_seconds)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'M0', 'E0', ?)""",
            [
                (
                    TEST_USER_ID,
                    "sister",
                    "姐姐",
                    6.0,
                    "explorer",
                    "🦄",
                    '["小兔子","彩虹","恐龙","草莓"]',
                    900,
                ),
                (
                    TEST_USER_ID,
                    "brother",
                    "弟弟",
                    3.5,
                    "director",
                    "🦖",
                    '["挖掘机","小青蛙","小汽车","积木"]',
                    600,
                ),
            ],
        )


def learner_repo(db_path: Path, default_pin: str = "1234") -> SQLiteLearnerRepository:
    repo = SQLiteLearnerRepository(db_path, default_pin)
    seed_profiles(db_path)
    return repo


def storybook_repo(db_path: Path) -> StorybookRepository:
    store = StorybookRepository(db_path)
    seed_profiles(db_path)
    return store


def create_seeded_app(**kwargs):
    db_path = kwargs["db_path"]
    learner_repo(db_path)
    config = AuthRuntimeConfig(
        registration_invite_code=kwargs.get("access_passcode", ""),
        user_daily_ai_call_limit=10000,
        user_daily_image_limit=10000,
        user_daily_budget_usd=1000,
    )
    return production_app(**kwargs, auth_config=config)


def authenticated_client(app) -> TestClient:
    client = TestClient(app, headers={"X-Requested-With": "fetch", "Origin": "http://testserver"})
    response = client.post(
        "/api/auth/login", json={"username": TEST_USERNAME, "password": TEST_PASSWORD}
    )
    assert response.status_code == 200, response.text
    return client

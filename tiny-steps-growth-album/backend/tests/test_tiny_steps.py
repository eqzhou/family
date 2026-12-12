"""Tests for Tiny Steps (小脚印) growth timeline aggregation, CRUD, stars, and tenant isolation."""

from __future__ import annotations

from datetime import timedelta
from pathlib import Path

from fastapi.testclient import TestClient
from qinzi_hub.domain.models import EarnedSticker, IllustratedStorybook, IllustratedStoryPage
from qinzi_hub.repository.auth_repo import AuthRepository
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.repository.storybook_store import StorybookRepository
from qinzi_hub.safety.password import hash_password
from qinzi_hub.safety.session_auth import (
    CSRF_HEADER_NAME,
    SESSION_COOKIE_NAME,
    format_utc_iso,
    generate_session_token,
    hash_session_token,
    utc_now,
)
from tiny_steps.api.app import create_app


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
    client.headers.update(
        {
            "Origin": "http://testserver",
            CSRF_HEADER_NAME: "1",
        }
    )
    return client, user.id


def test_growth_album_aggregates_milestones_artworks_books_and_isolates_tenants(
    tmp_path: Path,
) -> None:
    db_path = tmp_path / "tiny_steps.db"
    app = create_app(db_path=db_path)
    auth_repo = AuthRepository(db_path)
    repo = SQLiteLearnerRepository(db_path)
    book_store = StorybookRepository(db_path)
    stars_store = StarsRepository(db_path)

    client_a, user_a = _login_client(app, auth_repo, "parent_a")
    client_b, _user_b = _login_client(app, auth_repo, "parent_b")

    child = repo.create_child(user_a, display_name="果果", age_years=6.0, mode="explorer")
    repo.save_sticker(
        user_a,
        EarnedSticker(
            id="stk-demo1",
            child_id=child.id,
            english_phrase="two yellow ducks by a sunny pond",
            icon_key="duck",
            color_hex="#F59E0B",
            created_at="2026-12-10T10:00:00",
        ),
    )
    book_store.save_book(
        user_a,
        IllustratedStorybook(
            id="bk-demo1",
            child_id=child.id,
            title_en="Little Rabbit Moon",
            title_zh="小兔望月亮",
            protagonist="rabbit",
            theme="friendship",
            pages=[
                IllustratedStoryPage(
                    page_number=1,
                    english_text="Little rabbit looks at the moon.",
                    chinese_caption="小兔子抬头看月亮。",
                )
            ],
            created_at="2026-12-11T20:00:00",
        ),
    )

    create_res = client_a.post(
        f"/api/growth-album/{child.id}/milestones",
        json={
            "category": "body_growth",
            "title_zh": "冬季身高体重小打卡",
            "note_zh": "学会自己系鞋带啦！",
            "happened_date": "2026-12-12",
            "icon_key": "trophy_crown",
            "height_cm": 116.5,
            "weight_kg": 20.8,
        },
    )
    assert create_res.status_code == 201
    created_payload = create_res.json()
    assert created_payload["stars_earned"] == 1
    milestone_id = created_payload["milestone"]["id"]
    assert stars_store.get_summary(user_a, child.id).available_stars == 1

    album_res = client_a.get(f"/api/growth-album/{child.id}")
    assert album_res.status_code == 200
    album = album_res.json()
    assert album["milestone_count"] == 1
    assert album["artwork_count"] == 1
    assert album["storybook_count"] == 1
    assert album["body_growth"]["latest_height_cm"] == 116.5
    assert album["body_growth"]["latest_weight_kg"] == 20.8
    kinds = [e["kind"] for e in album["entries"]]
    assert "milestone" in kinds and "artwork" in kinds and "storybook" in kinds

    # Cross-tenant access must return 404
    assert client_b.get(f"/api/growth-album/{child.id}").status_code == 404
    assert (
        client_b.delete(f"/api/growth-album/{child.id}/milestones/{milestone_id}").status_code
        == 404
    )

    # Deleting milestone removes it cleanly; cascade child delete purges remaining milestones
    del_res = client_a.delete(f"/api/growth-album/{child.id}/milestones/{milestone_id}")
    assert del_res.status_code == 200
    assert client_a.get(f"/api/growth-album/{child.id}").json()["milestone_count"] == 0

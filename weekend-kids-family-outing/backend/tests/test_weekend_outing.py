"""Tests for Weekend Outing places, packing templates, dual-weather LLM planner & isolation."""

from __future__ import annotations

from datetime import timedelta
from pathlib import Path

from fastapi.testclient import TestClient
from qinzi_hub.domain.auth import QuotaCheckResult, UserDailyQuota
from qinzi_hub.gateway.mock_gateway import DeterministicMockAdapter
from qinzi_hub.repository.auth_repo import AuthRepository
from qinzi_hub.repository.sqlite_conn import open_sqlite_connection
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.safety.password import hash_password
from qinzi_hub.safety.quota import QuotaExceededError
from qinzi_hub.safety.session_auth import (
    CSRF_HEADER_NAME,
    SESSION_COOKIE_NAME,
    format_utc_iso,
    generate_session_token,
    hash_session_token,
    utc_now,
)
from weekend_outing.api.app import create_app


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


class _SparseDualGateway(DeterministicMockAdapter):
    """Returns minimal LLM payload missing nap/meal buffers and only 4 bingo items."""

    def __init__(self) -> None:
        self.prompts: list[str] = []

    def complete_structured(self, *, tier, system_prompt, user_prompt, response_model):
        self.prompts.append(user_prompt)
        return response_model.model_validate(
            {
                "title_zh": "AI 森林观鸟日",
                "sunny_plan": {
                    "title_zh": "晴天观鸟",
                    "summary_zh": "草坪轻徒步",
                    "timeline": [
                        {"time_slot": "09:30-10:00", "title_zh": "出发", "kind": "travel"},
                        {"time_slot": "10:00-11:30", "title_zh": "观鸟", "kind": "activity"},
                        {"time_slot": "15:00-15:30", "title_zh": "返程", "kind": "travel"},
                    ],
                },
                "rainy_plan": {
                    "title_zh": "雨天自然馆",
                    "summary_zh": "室内标本探索",
                    "timeline": [
                        {"time_slot": "09:30-10:00", "title_zh": "到达", "kind": "travel"},
                        {"time_slot": "10:00-11:30", "title_zh": "看展", "kind": "activity"},
                        {"time_slot": "15:00-15:30", "title_zh": "回家", "kind": "travel"},
                    ],
                },
                "bingo_items": [
                    {"task_zh": f"任务 {i}", "hint_zh": "仔细观察", "skill_tag": "自然观察"}
                    for i in range(1, 5)
                ],
            }
        )


class _BrokenGateway(DeterministicMockAdapter):
    def complete_structured(self, *, tier, system_prompt, user_prompt, response_model):
        raise RuntimeError("simulated relay timeout")


class _QuotaGateway(DeterministicMockAdapter):
    def complete_structured(self, *, tier, system_prompt, user_prompt, response_model):
        quota = UserDailyQuota(
            user_id="usr_test",
            usage_date="2026-12-20",
            ai_calls_used=100,
            ai_calls_limit=100,
            image_calls_used=0,
            image_calls_limit=10,
            tts_calls_used=0,
            tts_calls_limit=100,
            stt_calls_used=0,
            stt_calls_limit=100,
            estimated_cost_usd=1.0,
            daily_cost_limit_usd=1.0,
        )
        raise QuotaExceededError(
            QuotaCheckResult(
                allowed=False,
                reason="daily_ai_call_limit_exceeded",
                message="今日额度已用完",
                retry_after_seconds=60,
                quota=quota,
            )
        )


def test_outing_places_templates_and_tenant_isolation(tmp_path: Path) -> None:
    db_path = tmp_path / "outing.db"
    app = create_app(db_path=db_path, gateway=DeterministicMockAdapter())
    auth_repo = AuthRepository(db_path)
    client_a, _uid_a = _login_client(app, auth_repo, "fam_a")
    client_b, _uid_b = _login_client(app, auth_repo, "fam_b")

    # Auth & CSRF boundaries
    anon = TestClient(app, base_url="http://testserver")
    assert anon.get("/api/weekend-outing/places").status_code == 401
    assert anon.get("/api/health").json()["ok"] is True

    # Invalid age range rejected
    bad_place = client_a.post(
        "/api/weekend-outing/places",
        json={"name_zh": "测试公园", "min_age": 6, "max_age": 3},
    )
    assert bad_place.status_code == 422

    # Places CRUD + filters
    p1 = client_a.post(
        "/api/weekend-outing/places",
        json={
            "name_zh": "自然博物馆",
            "setting_type": "indoor",
            "rain_friendly": True,
            "drive_minutes": 20,
            "stroller_friendly": True,
            "nursing_room": True,
            "min_age": 2,
            "max_age": 10,
            "reservation_tip_zh": "提前3天预约",
            "pitfall_notes_zh": "周一闭馆",
            "tags": ["恐龙", "恐龙", "避雨"],
        },
    )
    assert p1.status_code == 201
    place_id = p1.json()["id"]
    assert p1.json()["tags"] == ["恐龙", "避雨"]

    p2 = client_a.post(
        "/api/weekend-outing/places",
        json={"name_zh": "河滨公园", "setting_type": "outdoor", "rain_friendly": False, "drive_minutes": 50},
    )
    assert p2.status_code == 201

    rain_res = client_a.get("/api/weekend-outing/places?rain_friendly=true&max_drive=30")
    assert [p["id"] for p in rain_res.json()] == [place_id]
    assert [p["id"] for p in client_a.get("/api/weekend-outing/places?q=恐龙").json()] == [place_id]

    patched = client_a.patch(
        f"/api/weekend-outing/places/{place_id}",
        json={"drive_minutes": 18, "pitfall_notes_zh": "早9点前停车空位多"},
    )
    assert patched.status_code == 200
    assert patched.json()["drive_minutes"] == 18

    # Cross-tenant isolation
    assert client_b.get("/api/weekend-outing/places").json() == []
    assert client_b.patch(f"/api/weekend-outing/places/{place_id}", json={"name_zh": "劫持"}).status_code == 404
    assert client_b.delete(f"/api/weekend-outing/places/{place_id}").status_code == 404

    # Default packing templates seeded once & readable without write lock
    tpls = client_a.get("/api/weekend-outing/packing-templates").json()
    assert len(tpls) == 4
    assert {t["category"] for t in tpls} == {"water_play", "park", "museum", "camping"}
    with open_sqlite_connection(db_path) as writer:
        writer.execute("BEGIN IMMEDIATE")
        assert len(client_a.get("/api/weekend-outing/packing-templates").json()) == 4

    custom_tpl = client_a.post(
        "/api/weekend-outing/packing-templates",
        json={
            "category": "custom",
            "title_zh": "高铁短途包",
            "items": [{"id": "i1", "label_zh": "安静贴纸书", "essential": True}],
        },
    )
    assert custom_tpl.status_code == 201
    custom_tpl_id = custom_tpl.json()["id"]
    assert client_b.delete(f"/api/weekend-outing/packing-templates/{custom_tpl_id}").status_code == 404
    assert client_a.patch(
        f"/api/weekend-outing/packing-templates/{custom_tpl_id}",
        json={"title_zh": "高铁长途包"},
    ).json()["title_zh"] == "高铁长途包"
    assert client_a.delete(f"/api/weekend-outing/packing-templates/{custom_tpl_id}").status_code == 200

    # Deleting a place clears plan.place_id while preserving place_name_zh snapshot
    pln = client_a.post(
        "/api/weekend-outing/plans",
        json={"title_zh": "周末恐龙展", "place_id": place_id, "category": "museum"},
    )
    assert pln.status_code == 201
    plan_id = pln.json()["id"]
    assert client_a.delete(f"/api/weekend-outing/places/{place_id}").status_code == 200
    fetched = client_a.get(f"/api/weekend-outing/plans/{plan_id}").json()
    assert fetched["place_id"] is None
    assert fetched["place_name_zh"] == "自然博物馆"


def test_outing_dual_plan_llm_padding_offline_fallback_and_errors(tmp_path: Path) -> None:
    db_path = tmp_path / "planner.db"
    sparse_gw = _SparseDualGateway()
    app = create_app(db_path=db_path, gateway=sparse_gw)
    auth_repo = AuthRepository(db_path)
    repo = SQLiteLearnerRepository(db_path)
    client, uid = _login_client(app, auth_repo, "planner_parent")
    repo.create_child(
        uid,
        display_name="姐姐",
        age_years=6.0,
        mode="explorer",
        interests=["恐龙"],
        math_stage="M2",
        english_stage="E2",
    )
    repo.create_child(
        uid,
        display_name="弟弟",
        age_years=3.5,
        mode="director",
        interests=["挖土机"],
        math_stage="M0",
        english_stage="E0",
    )

    # AI path normalizes missing meal/nap buffers and pads bingo to 6 items
    ai_res = client.post(
        "/api/weekend-outing/plans/generate",
        json={"category": "park", "drive_limit_minutes": 30, "needs_stroller": True},
    )
    assert ai_res.status_code == 201
    ai_plan = ai_res.json()
    assert ai_plan["generated_by"] == "ai"
    assert len(ai_plan["bingo_items"]) == 6
    assert any(s["kind"] == "meal" for s in ai_plan["sunny_plan"]["timeline"])
    assert any(s["kind"] == "nap" for s in ai_plan["sunny_plan"]["timeline"])
    assert any(s["kind"] == "meal" for s in ai_plan["rainy_plan"]["timeline"])
    assert any(s["kind"] == "nap" for s in ai_plan["rainy_plan"]["timeline"])
    assert len(ai_plan["packing_items"]) >= 4
    assert "M2" in sparse_gw.prompts[0] and "E2" in sparse_gw.prompts[0] and "恐龙" in sparse_gw.prompts[0]

    # Preview-only does not persist
    preview_res = client.post(
        "/api/weekend-outing/plans/generate",
        json={"category": "camping", "save": False},
    )
    assert preview_res.status_code == 201
    assert preview_res.json()["id"] == "preview"
    assert len(client.get("/api/weekend-outing/plans").json()) == 1

    # Offline fallback when gateway returns None
    offline_app = create_app(db_path=db_path, gateway=DeterministicMockAdapter())
    offline_client = TestClient(offline_app, base_url="http://testserver")
    offline_client.cookies.update(client.cookies)
    offline_client.headers.update(client.headers)
    off_res = offline_client.post("/api/weekend-outing/plans/generate", json={"category": "water_play"})
    assert off_res.status_code == 201
    off_plan = off_res.json()
    assert off_plan["generated_by"] == "offline_fallback"
    assert 6 <= len(off_plan["bingo_items"]) <= 8
    assert any(s["kind"] == "nap" for s in off_plan["sunny_plan"]["timeline"])

    # Exception fallback when gateway raises RuntimeError
    broken_app = create_app(db_path=db_path, gateway=_BrokenGateway())
    broken_client = TestClient(broken_app, base_url="http://testserver")
    broken_client.cookies.update(client.cookies)
    broken_client.headers.update(client.headers)
    brk_res = broken_client.post("/api/weekend-outing/plans/generate", json={"category": "museum"})
    assert brk_res.status_code == 201
    assert brk_res.json()["generated_by"] == "offline_fallback"

    # QuotaExceededError still surfaces as HTTP 429 inside the full hub app
    from early_learning.api.app import create_app as create_hub_app

    hub_quota_app = create_hub_app(db_path=db_path, gateway=_QuotaGateway())
    q_client = TestClient(hub_quota_app, base_url="http://testserver")
    q_client.cookies.update(client.cookies)
    q_client.headers.update(client.headers)
    assert q_client.post("/api/weekend-outing/plans/generate", json={"category": "park"}).status_code == 429

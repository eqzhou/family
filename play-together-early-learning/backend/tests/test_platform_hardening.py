"""Regression tests for platform hardening: body limits, schemas, XFF, timezone, quotas, stages."""

from __future__ import annotations

import asyncio
import base64
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest
from auth_test_support import TEST_USER_ID, authenticated_client
from auth_test_support import create_seeded_app as create_app
from auth_test_support import learner_repo as SQLiteLearnerRepository
from early_learning.agents.tutor_agents import PlannerAgent
from early_learning.api.body_limit import MaxBodySizeMiddleware
from early_learning.orchestrator.printable_and_stickers import (
    _decode_png_data_url,
    mint_magic_sticker,
)
from qinzi_hub.domain.auth import UserQuotaPolicy
from qinzi_hub.domain.models import ChildProfile, MasteryRecord
from qinzi_hub.gateway.mock_gateway import DeterministicMockAdapter
from qinzi_hub.repository.ai_usage_repo import AiUsageRepository
from qinzi_hub.safety.quota import QuotaExceededError, seconds_until_next_day
from qinzi_hub.safety.session_auth import extract_client_ip
from qinzi_hub.time_utils import app_timezone, app_today


def test_body_size_middleware_rejects_oversized_content_length_and_chunked_streams() -> None:
    async def ok_app(scope, receive, send):
        while True:
            msg = await receive()
            if not msg.get("more_body", False):
                break
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b"ok", "more_body": False})

    guarded = MaxBodySizeMiddleware(
        ok_app, default_limit_bytes=1024, path_limits={"/big": 4096}
    )

    async def invoke(path: str, chunks: list[bytes], content_length: int | None = None) -> int:
        headers: list[tuple[bytes, bytes]] = []
        if content_length is not None:
            headers.append((b"content-length", str(content_length).encode("ascii")))
        scope = {"type": "http", "method": "POST", "path": path, "headers": headers}
        queue = list(chunks)
        status_holder: list[int] = []

        async def receive():
            if not queue:
                return {"type": "http.request", "body": b"", "more_body": False}
            chunk = queue.pop(0)
            return {"type": "http.request", "body": chunk, "more_body": bool(queue)}

        async def send(message):
            if message["type"] == "http.response.start":
                status_holder.append(int(message["status"]))

        await guarded(scope, receive, send)
        return status_holder[0]

    # Content-Length exceeding default limit fails fast with 413
    assert asyncio.run(invoke("/api/normal", [b"x"], content_length=2048)) == 413
    # Chunked body without Content-Length exceeding default limit fails with 413
    assert asyncio.run(invoke("/api/normal", [b"a" * 600, b"b" * 600])) == 413
    # Path override allows larger payload up to 4096 bytes
    assert asyncio.run(invoke("/big", [b"a" * 2048])) == 200
    assert asyncio.run(invoke("/big", [b"a" * 2500, b"b" * 2500])) == 413


def test_http_body_limit_and_schema_bounds_on_magic_canvas_and_routes(tmp_path: Path) -> None:
    app = create_app(db_path=tmp_path / "bounds.db", gateway=DeterministicMockAdapter())
    client = authenticated_client(app)

    # Normal route > 1 MiB rejected with 413 before Pydantic buffering
    huge_payload = '{"text":"' + ("a" * (1_100_000)) + '"}'
    resp_413 = client.post(
        "/api/speech/tts",
        content=huge_payload.encode("utf-8"),
        headers={"Content-Type": "application/json"},
    )
    assert resp_413.status_code == 413

    # MagicCanvasReq rejects oversized fields and non-PNG data URLs with 422
    assert (
        client.post(
            "/api/magic-canvas",
            json={"child_id": "sister", "custom_idea": "x" * 201},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/magic-canvas",
            json={"child_id": "sister", "prep_phrase": "in " * 40},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/magic-canvas",
            json={"child_id": "sister", "sketch_data_url": "data:text/html;base64,PGgxPmg8L2gxPg=="},
        ).status_code
        == 422
    )

    # Other tightened routes reject oversized string inputs
    assert (
        client.post(
            "/api/math-labs/sister/record",
            json={"skill_id": "x" * 65, "correct": True},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/english/sister/lab/record",
            json={"skill_id": "phonics", "detail_note": "y" * 301},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/auth/change-password",
            json={"current_password": "a" * 129, "new_password": "new-password-123"},
        ).status_code
        == 422
    )


def test_png_sketch_signature_check_and_ascii_custom_idea_cap(tmp_path: Path) -> None:
    # Header says PNG, but bytes are not PNG magic signature -> rejected
    fake_png_b64 = base64.b64encode(b"NOT_A_PNG_PAYLOAD").decode("ascii")
    assert _decode_png_data_url(f"data:image/png;base64,{fake_png_b64}") is None

    # Real PNG magic header -> accepted
    real_png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 16
    real_png_b64 = base64.b64encode(real_png_bytes).decode("ascii")
    assert _decode_png_data_url(f"data:image/png;base64,{real_png_b64}") == real_png_bytes

    # ASCII custom_idea is capped at 120 characters just like non-ASCII ideas
    repo = SQLiteLearnerRepository(db_path=tmp_path / "idea.db")
    long_ascii = "two happy ducks " * 15  # 240 chars
    sticker = mint_magic_sticker(
        repo=repo,
        gateway=DeterministicMockAdapter(),
        drawings_dir=tmp_path / "drawings",
        user_id=TEST_USER_ID,
        child_id="sister",
        custom_idea=long_ascii,
    )
    assert len(sticker.english_phrase) <= 120


def test_extract_client_ip_handles_single_proxy_multi_hop_cdn_and_direct_spoof() -> None:
    # Single reverse proxy (Caddy on loopback / Docker bridge): rightmost non-loopback wins
    assert extract_client_ip("127.0.0.1", "10.0.0.1, 203.0.113.9") == "203.0.113.9"
    assert extract_client_ip("172.17.0.1", "10.0.0.1, 203.0.113.9") == "203.0.113.9"
    assert extract_client_ip("172.17.0.1", "203.0.113.9, 127.0.0.1") == "203.0.113.9"

    # Multi-hop proxy (CDN -> Caddy): skips configured trusted CDN CIDR from the right
    assert (
        extract_client_ip(
            "172.17.0.1",
            "1.1.1.1, 203.0.113.9, 173.245.48.10",
            trusted_proxies=("173.245.48.0/20",),
        )
        == "203.0.113.9"
    )
    # Also works when Uvicorn already rewrote client_host to the CDN edge IP
    assert (
        extract_client_ip(
            "173.245.48.10",
            "1.1.1.1, 203.0.113.9, 173.245.48.10",
            trusted_proxies=("173.245.48.0/20",),
        )
        == "203.0.113.9"
    )

    # Direct non-local peer (including TEST-NET and public IPs) cannot spoof X-Forwarded-For
    assert extract_client_ip("198.51.100.7", "1.2.3.4, 5.6.7.8") == "198.51.100.7"
    assert extract_client_ip("43.172.82.238", "1.2.3.4, 5.6.7.8") == "43.172.82.238"


def test_app_timezone_config_and_atomic_quota_override_reserve(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.delenv("APP_TIMEZONE", raising=False)
    assert app_timezone() == ZoneInfo("Asia/Shanghai")
    assert 1 <= seconds_until_next_day() <= 86400

    monkeypatch.setenv("APP_TIMEZONE", "UTC")
    assert app_timezone() == ZoneInfo("UTC")

    monkeypatch.setenv("APP_TIMEZONE", "Invalid/Zone")
    assert str(app_timezone()) == "UTC"

    monkeypatch.setenv("APP_TIMEZONE", "Asia/Shanghai")
    usage = AiUsageRepository(tmp_path / "quota.db")
    default_policy = UserQuotaPolicy(
        daily_budget_usd=1.0, daily_ai_call_limit=5, daily_image_limit=2
    )
    tight_override = UserQuotaPolicy(
        daily_budget_usd=1.0, daily_ai_call_limit=1, daily_image_limit=1
    )
    usage.set_user_quota_override(TEST_USER_ID, tight_override)

    snapshot, override = usage.get_effective_quota_snapshot(
        TEST_USER_ID, default_policy=default_policy
    )
    assert override == tight_override
    assert snapshot.ai_call_limit == 1
    assert snapshot.usage_date == app_today().isoformat()

    usage.reserve(TEST_USER_ID, default_policy=default_policy, kind="llm", estimated_cost_usd=0.01)
    with pytest.raises(QuotaExceededError):
        usage.reserve(
            TEST_USER_ID, default_policy=default_policy, kind="llm", estimated_cost_usd=0.01
        )


def test_planner_stage_upgrade_handles_terminal_and_unknown_stages_safely() -> None:
    planner = PlannerAgent()
    mastery = [
        MasteryRecord(child_id="c1", domain="math", skill_id="word_problem_1step", level=2),
        MasteryRecord(child_id="c1", domain="math", skill_id="reverse_story", level=2),
        MasteryRecord(child_id="c1", domain="math", skill_id="fair_share", level=2),
    ]
    terminal = ChildProfile(
        id="c1",
        display_name="姐",
        age_years=6,
        avatar_emoji="🌟",
        mode="explorer",
        math_stage="M3",
        english_stage="E3",
    )
    assert planner.compute_stage_upgrades(terminal, mastery) == ("M3", "E3")

    unknown = ChildProfile.model_construct(
        id="c2",
        display_name="测",
        age_years=6,
        avatar_emoji="🌟",
        mode="explorer",
        interests=[],
        math_stage="M99",
        english_stage="E99",
    )
    assert planner.compute_stage_upgrades(unknown, mastery) == ("M99", "E99")


def test_sqlite_online_backup_integrity_and_retention(tmp_path: Path) -> None:
    import importlib.util
    import os
    import sqlite3
    from datetime import datetime, timedelta
    from zoneinfo import ZoneInfo

    repo_root = Path(__file__).resolve().parents[3]
    spec = importlib.util.spec_from_file_location(
        "backup_family_db", repo_root / "scripts" / "backup_family_db.py"
    )
    assert spec is not None and spec.loader is not None
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)

    db_path = tmp_path / "family_learning.db"
    conn = sqlite3.connect(db_path)
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT)")
    conn.execute("INSERT INTO items (name) VALUES ('storybook')")
    conn.commit()
    conn.close()

    backup_dir = tmp_path / "backups"
    now = datetime(2026, 12, 11, 3, 30, tzinfo=ZoneInfo("Asia/Shanghai"))
    old_ts = (now - timedelta(days=20)).timestamp()
    backup_dir.mkdir()
    for i in range(4):
        stale = backup_dir / f"daily-2026110{i}-033000.db"
        stale.write_bytes(b"placeholder")
        os.utime(stale, (old_ts - i * 10, old_ts - i * 10))

    created, pruned = mod.backup_sqlite_database(
        db_path, backup_dir, prefix="daily", retain_days=14, min_keep=2, now=now
    )
    assert created.is_file()
    assert not list(backup_dir.glob("*.tmp*"))
    assert len(pruned) == 3  # 5 total -> newest 2 preserved (1 fresh + 1 oldest floor), 3 pruned
    verify_conn = sqlite3.connect(created)
    try:
        assert verify_conn.execute("SELECT name FROM items").fetchall() == [("storybook",)]
    finally:
        verify_conn.close()

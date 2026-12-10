"""Production adapter billing is attributed to each invocation, including failed parsing."""

from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from types import SimpleNamespace

import pytest
from auth_api_support import CSRF, add_child, register
from early_learning.api.app import create_app
from early_learning.quota_gateway import QuotaGateway
from fastapi.testclient import TestClient
from pydantic import BaseModel
from qinzi_hub.domain.auth import UserQuotaPolicy
from qinzi_hub.gateway.billing import capture_usage
from qinzi_hub.gateway.env_slots import AuthRuntimeConfig, KeySlot, load_auth_runtime_config
from qinzi_hub.gateway.llm_gateway import OpenAIAdapter
from qinzi_hub.repository.ai_usage_repo import AiUsageRepository
from qinzi_hub.safety.quota import QuotaExceededError


class Answer(BaseModel):
    value: str


def adapter(tmp_path, monkeypatch, *, parse=None, speech=None, transcription=None):
    gateway = OpenAIAdapter(env_path=tmp_path / "absent", slots=[KeySlot("test", "fixture-key")])
    client = SimpleNamespace(
        chat=SimpleNamespace(completions=SimpleNamespace(parse=parse)),
        audio=SimpleNamespace(
            speech=SimpleNamespace(create=speech),
            transcriptions=SimpleNamespace(create=transcription),
        ),
    )
    monkeypatch.setattr(gateway, "_client_for", lambda slot: client)
    return gateway


def parsed(tokens=200):
    return SimpleNamespace(
        usage=SimpleNamespace(prompt_tokens=tokens, completion_tokens=80),
        choices=[SimpleNamespace(message=SimpleNamespace(parsed=Answer(value="ok")))],
    )


def invoke(gateway):
    return gateway.complete_structured(
        tier="fast", system_prompt="s", user_prompt="u", response_model=Answer
    )


def test_tiny_dollar_budget_accumulates_real_adapter_cost_and_blocks(tmp_path, monkeypatch):
    gateway = adapter(tmp_path, monkeypatch, parse=lambda **kw: parsed())
    repo = AiUsageRepository(tmp_path / "usage.db")
    policy = UserQuotaPolicy(daily_budget_usd=0.0001, daily_ai_call_limit=0)
    wrapped = QuotaGateway(gateway, repo, policy, "alice")
    assert invoke(wrapped) == Answer(value="ok")
    quota = repo.get_daily_usage("alice", policy=policy)
    assert quota.estimated_cost_usd == pytest.approx(0.00013)
    assert quota.ai_calls == 1
    with pytest.raises(QuotaExceededError):
        invoke(wrapped)


@pytest.mark.parametrize("kind,expected", [("tts", 0.00080125), ("stt", 0.000645)])
def test_speech_adapter_settles_cost_and_preserves_unbilled_failures(
    tmp_path, monkeypatch, kind, expected
):
    gateway = adapter(
        tmp_path,
        monkeypatch,
        speech=lambda **kw: SimpleNamespace(read=lambda: b"mp3"),
        transcription=lambda **kw: SimpleNamespace(text="hello"),
    )
    repo = AiUsageRepository(tmp_path / "usage.db")
    policy = UserQuotaPolicy(daily_budget_usd=0.001, daily_ai_call_limit=0)
    wrapped = QuotaGateway(gateway, repo, policy, "alice")

    def call():
        return wrapped.speak("hello") if kind == "tts" else wrapped.transcribe(b"audio")

    assert call()
    assert repo.get_daily_usage("alice", policy=policy).estimated_cost_usd == pytest.approx(
        expected, abs=0.0000005
    )
    with pytest.raises(QuotaExceededError):
        call()
    # Tiny budget rejects speech before a charge can occur.
    tiny = QuotaGateway(
        gateway, repo, UserQuotaPolicy(daily_budget_usd=0.0001, daily_ai_call_limit=0), "tiny"
    )
    with pytest.raises(QuotaExceededError):
        tiny.speak("hello") if kind == "tts" else tiny.transcribe(b"audio")
    assert repo.get_daily_usage("tiny", policy=policy).ai_calls == 0


def test_prebilling_failure_refunds_count_and_money(tmp_path):
    gateway = OpenAIAdapter(env_path=tmp_path / "absent", slots=[])
    repo = AiUsageRepository(tmp_path / "usage.db")
    policy = UserQuotaPolicy(daily_budget_usd=1)
    wrapped = QuotaGateway(gateway, repo, policy, "alice")
    assert invoke(wrapped) is None
    assert wrapped.speak("hello") is None
    assert wrapped.transcribe(b"audio") is None
    assert wrapped.render_drawing("test").image_bytes is None
    quota = repo.get_daily_usage("alice", policy=policy)
    assert (
        quota.ai_calls,
        quota.image_calls,
        quota.tts_calls,
        quota.stt_calls,
        quota.estimated_cost_usd,
    ) == (0, 0, 0, 0, 0)


def test_concurrent_users_receive_only_their_own_receipts(tmp_path, monkeypatch):
    barrier = Barrier(2)

    def parse(**kwargs):
        barrier.wait(timeout=5)
        return parsed(int(kwargs["messages"][1]["content"]))

    gateway = adapter(tmp_path, monkeypatch, parse=parse)
    repo = AiUsageRepository(tmp_path / "usage.db")
    policy = UserQuotaPolicy(daily_budget_usd=0)

    def run(user, tokens):
        wrapped = QuotaGateway(gateway, repo, policy, user)
        return wrapped.complete_structured(
            tier="fast", system_prompt="s", user_prompt=str(tokens), response_model=Answer
        )

    with ThreadPoolExecutor(max_workers=2) as pool:
        jobs = [pool.submit(run, user, tokens) for user, tokens in [("alice", 200), ("bob", 400)]]
        assert all(job.result().value == "ok" for job in jobs)
    assert repo.get_daily_usage("alice", policy=policy).estimated_cost_usd == pytest.approx(0.00013)
    assert repo.get_daily_usage("bob", policy=policy).estimated_cost_usd == pytest.approx(0.00018)


def test_budget_reservation_is_atomic_under_concurrency(tmp_path):
    repo = AiUsageRepository(tmp_path / "usage.db")
    policy = UserQuotaPolicy(daily_budget_usd=0.0001, daily_ai_call_limit=0)

    def reserve():
        try:
            repo.reserve("alice", policy=policy, kind="llm", estimated_cost_usd=0.0001)
            return True
        except QuotaExceededError:
            return False

    with ThreadPoolExecutor(max_workers=4) as pool:
        assert sum(pool.map(lambda _: reserve(), range(4))) == 1


def test_api_text_actual_sdk_usage_and_tiny_budget_429(tmp_path, monkeypatch):
    gateway = adapter(tmp_path, monkeypatch, parse=lambda **kw: parsed())
    # The roleplay agent can use its normal offline fallback after a billed invalid response.
    client_sdk = gateway._client_for(gateway._slots[0])
    client_sdk.chat.completions.parse = lambda **kw: SimpleNamespace(
        usage=SimpleNamespace(prompt_tokens=200, completion_tokens=80),
        choices=[SimpleNamespace(message=SimpleNamespace(parsed=None))],
    )
    client_sdk.chat.completions.create = lambda **kw: SimpleNamespace(
        usage=SimpleNamespace(prompt_tokens=200, completion_tokens=80),
        choices=[SimpleNamespace(message=SimpleNamespace(content="{}"))],
    )
    config = load_auth_runtime_config(env_map={"USER_DAILY_BUDGET_USD": "0.0001", "USER_DAILY_AI_CALL_LIMIT": "0"})
    app = create_app(db_path=tmp_path / "api.db", gateway=gateway, auth_config=config)
    client = TestClient(app, headers=CSRF)
    register(client, "alice")
    child = add_child(client)
    scenario = client.get("/api/english/roleplay/scenarios").json()["scenarios"][0]["id"]
    url = f"/api/english/{child}/roleplay/reply"
    body = {"scenario_id": scenario, "child_utterance": "hello"}
    assert client.post(url, json=body).status_code == 200
    quota = client.get("/api/auth/me").json()["quota"]
    assert quota["estimated_cost_usd"] == pytest.approx(0.00026)
    assert client.post(url, json=body).status_code == 429


def test_api_voice_cost_cache_and_429(tmp_path, monkeypatch):
    gateway = adapter(
        tmp_path, monkeypatch, speech=lambda **kw: SimpleNamespace(read=lambda: b"mp3")
    )
    config = AuthRuntimeConfig(user_daily_budget_usd=0.001, user_daily_ai_call_limit=0)
    app = create_app(db_path=tmp_path / "api.db", gateway=gateway, auth_config=config)
    client = TestClient(app, headers=CSRF)
    register(client, "alice")
    assert client.post("/api/speech/tts", json={"text": "hello"}).content == b"mp3"
    quota = client.get("/api/auth/me").json()["quota"]
    assert quota["estimated_cost_usd"] == pytest.approx(0.000801, abs=0.0000005)
    assert client.post("/api/speech/tts", json={"text": "hello"}).status_code == 200
    assert client.get("/api/auth/me").json()["quota"] == quota
    assert client.post("/api/speech/tts", json={"text": "different"}).status_code == 429


def test_nested_capture_restores_outer_receipt():
    from qinzi_hub.gateway.billing import record_charge

    with capture_usage() as outer:
        record_charge(0.1)
        with capture_usage() as inner:
            record_charge(0.2)
        record_charge(0.3)
    assert outer.cost_usd == pytest.approx(0.4) and inner.cost_usd == 0.2


def test_billed_audio_read_failure_is_settled(tmp_path, monkeypatch):
    def failed_read():
        raise RuntimeError("audio stream failed after successful response")

    gateway = adapter(tmp_path, monkeypatch, speech=lambda **kw: SimpleNamespace(read=failed_read))
    repo = AiUsageRepository(tmp_path / "usage.db")
    policy = UserQuotaPolicy(daily_budget_usd=1, daily_ai_call_limit=0)
    wrapped = QuotaGateway(gateway, repo, policy, "alice")
    assert wrapped.speak("hello") is None
    quota = repo.get_daily_usage("alice", policy=policy)
    assert quota.ai_calls == 1 and quota.tts_calls == 1
    assert quota.estimated_cost_usd > 0


def test_real_image_receipt_reconciles_reservation(tmp_path, monkeypatch):
    from qinzi_hub.gateway.image_studio import ImageRenderResult

    monkeypatch.setattr(
        "qinzi_hub.gateway.llm_gateway.render_storybook_image",
        lambda **kw: ImageRenderResult(image_bytes=b"image", model_used="test", slot_index=0),
    )
    gateway = adapter(tmp_path, monkeypatch)
    repo = AiUsageRepository(tmp_path / "usage.db")
    policy = UserQuotaPolicy(daily_budget_usd=1)
    wrapped = QuotaGateway(gateway, repo, policy, "alice")
    assert wrapped.render_drawing("test").image_bytes == b"image"
    quota = repo.get_daily_usage("alice", policy=policy)
    assert quota.image_calls == 1 and quota.ai_calls == 1
    assert quota.estimated_cost_usd == pytest.approx(0.03003)


def test_api_tiny_voice_budget_blocks_before_provider_charge(tmp_path, monkeypatch):
    def forbidden_provider(**kwargs):
        raise AssertionError("Tiny budget must block before billing")
    gateway = adapter(tmp_path, monkeypatch, speech=forbidden_provider, transcription=forbidden_provider)
    config = load_auth_runtime_config(env_map={"USER_DAILY_BUDGET_USD": "0.0001", "USER_DAILY_AI_CALL_LIMIT": "0"})
    app = create_app(db_path=tmp_path / "api.db", gateway=gateway, auth_config=config)
    client = TestClient(app, headers=CSRF)
    register(client, "alice")
    assert client.post("/api/speech/tts", json={"text": "hello"}).status_code == 429
    assert client.post("/api/speech/stt", files={"audio": ("a.webm", b"audio", "audio/webm")}).status_code == 429
    assert client.get("/api/auth/me").json()["quota"]["estimated_cost_usd"] == 0

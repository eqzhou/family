from pathlib import Path

import pytest
from qinzi_hub.domain.models import CostRecord, CostTracker
from qinzi_hub.gateway.env_slots import load_env_map, load_key_slots
from qinzi_hub.safety.guardrails import (
    evaluate_time_gate,
    sanitize_magic_canvas_prompt,
    sanitize_tutor_hint,
)


def test_load_key_slots_masks_secrets_and_orders_active_first(tmp_path: Path) -> None:
    dummy_slot1 = "demo-" + "slot1-placeholder-1111"
    dummy_slot2 = "demo-" + "slot2-placeholder-9999"
    env_file = tmp_path / ".env"
    env_file.write_text(
        "\n".join(
            [
                f"OPENAI_API_KEY={dummy_slot2}",
                "OPENAI_BASE_URL=https://relay-two.example.com/v1",
                f"OPENAI_API_KEY_1={dummy_slot1}",
                "OPENAI_BASE_URL_1=https://relay-one.example.com/v1",
                f"OPENAI_API_KEY_2={dummy_slot2}",
                "OPENAI_BASE_URL_2=https://relay-two.example.com/v1",
                "OPENAI_API_KEY_3=",
            ]
        ),
        encoding="utf-8",
    )

    slots = load_key_slots(env_path=env_file, include_process_env=False)
    assert len(slots) == 2
    assert slots[0].slot_label == "slot-2"
    assert slots[0].base_url == "https://relay-two.example.com/v1"
    assert slots[1].slot_label == "slot-1"

    summary = slots[0].masked_summary()
    assert "placeholder" not in summary.masked_key
    assert summary.masked_key.endswith("9999")


def test_immutable_cost_tracker_never_mutates_previous_instance() -> None:
    tracker = CostTracker(budget_limit_usd=0.10)
    updated = tracker.add(
        CostRecord(model="gpt-4o-mini", input_tokens=500, output_tokens=200, cost_usd=0.06)
    )
    over = updated.add(
        CostRecord(model="gpt-4o-mini", input_tokens=500, output_tokens=200, cost_usd=0.06)
    )

    assert tracker.total_cost_usd == 0.0
    assert not updated.over_budget
    assert over.over_budget


def test_sanitize_tutor_hint_blocks_answer_spoiler_on_early_attempts() -> None:
    fallback = "我们先看看十格阵还差几个满格呢？"
    leaked = sanitize_tutor_hint(
        hint_text="别着急，8 加 5 的答案其实是 13 哦！",
        forbidden_tokens={"13", "十三"},
        attempt_number=1,
        fallback_hint=fallback,
    )
    assert leaked == fallback

    # Word boundary check: answer "3" must not falsely block "30" or unrelated digits,
    # Wait: if forbidden is "3", hint with "13" should NOT be blocked!
    not_leaked = sanitize_tutor_hint(
        hint_text="我们一起看这 10 个格子和旁边的星星吧！",
        forbidden_tokens={"3"},
        attempt_number=1,
        fallback_hint=fallback,
    )
    assert not_leaked == "我们一起看这 10 个格子和旁边的星星吧！"

    # Attempt 3 allows full worked solution
    worked = sanitize_tutor_hint(
        hint_text="我们把 5 分成 2 和 3，凑成 10 再加 3 就是 13 啦！",
        forbidden_tokens={"13"},
        attempt_number=3,
        fallback_hint=fallback,
    )
    assert "13" in worked


def test_time_gate_locks_at_limit_and_respects_parent_bonus() -> None:
    unlimited = evaluate_time_gate(elapsed_seconds=99999, limit_seconds=0, bonus_seconds=0)
    assert not unlimited.locked

    open_state = evaluate_time_gate(elapsed_seconds=600, limit_seconds=900, bonus_seconds=0)
    assert not open_state.locked
    assert open_state.remaining_seconds == 300

    locked_state = evaluate_time_gate(elapsed_seconds=905, limit_seconds=900, bonus_seconds=0)
    assert locked_state.locked
    assert locked_state.remaining_seconds == 0

    unlocked_state = evaluate_time_gate(elapsed_seconds=905, limit_seconds=900, bonus_seconds=300)
    assert not unlocked_state.locked
    assert unlocked_state.remaining_seconds == 295

    unlimited_tracker = CostTracker(budget_limit_usd=0.0).add(
        CostRecord(model="gpt-image-2.6-flare", input_tokens=100, output_tokens=0, cost_usd=99.0)
    )
    assert not unlimited_tracker.over_budget


def test_magic_canvas_prompt_sanitizer_keeps_kid_friendly_english() -> None:
    prompt = sanitize_magic_canvas_prompt("two", "yellow", "ducks", "in a pond")
    assert "two yellow ducks in a pond" in prompt.lower()
    assert "children's picture book" in prompt.lower()
    assert "watercolor" in prompt.lower()

    sketch_prompt = sanitize_magic_canvas_prompt(
        "two yellow ducks", "", "", "", has_child_sketch=True
    )
    assert "preserve the child's original composition" in sketch_prompt.lower()


def test_active_slot_uses_its_own_relay_when_primary_url_is_unset(tmp_path: Path):
    config = tmp_path / "slots.conf"
    config.write_text(
        "OPENAI_API_KEY=demo\nOPENAI_API_KEY_2=demo\nOPENAI_BASE_URL_2=https://relay.example/v1\n"
    )
    (slot,) = load_key_slots(config, include_process_env=False)
    assert (slot.slot_label, slot.base_url) == ("slot-2", "https://relay.example/v1")


def test_explicit_config_path_and_container_pin(tmp_path: Path, monkeypatch):
    config = tmp_path / "test.conf"
    monkeypatch.setenv("OPENAI_ENV_PATH", str(config))
    with pytest.raises(FileNotFoundError, match="OPENAI_ENV_PATH"):
        load_env_map()
    config.touch()
    monkeypatch.setenv("PARENT_DEFAULT_PIN", "2468")
    assert load_env_map()["PARENT_DEFAULT_PIN"] == "2468"

from datetime import date
from pathlib import Path

from pydantic import BaseModel
from qinzi_hub.domain.models import LearningAttempt
from qinzi_hub.gateway.env_slots import KeySlot
from qinzi_hub.gateway.llm_gateway import OpenAIAdapter
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository


class SampleHint(BaseModel):
    encouragement: str
    socratic_question: str


def test_openai_adapter_fails_over_across_slots_and_halts_over_budget() -> None:
    calls: list[str] = []

    def fake_runner(
        slot: KeySlot, tier: str, sys_prompt: str, usr_prompt: str, schema: type[SampleHint]
    ):
        calls.append(slot.slot_label)
        if slot.slot_label == "slot-1":
            raise RuntimeError("429 rate limit simulated")
        return (
            SampleHint(encouragement="真棒的尝试！", socratic_question="十格阵还空几格呢？"),
            200,
            80,
        )

    test_keys = ["demo-1", "demo-2"]
    slots = [
        KeySlot(slot_label="slot-1", api_key=test_keys[0], base_url="https://api.example.com/v1"),
        KeySlot(slot_label="slot-2", api_key=test_keys[1], base_url="https://api.example.com/v1"),
    ]
    adapter = OpenAIAdapter(slots=slots, daily_budget_usd=0.00001, structured_runner=fake_runner)

    first = adapter.complete_structured(
        tier="fast",
        system_prompt="sys",
        user_prompt="usr",
        response_model=SampleHint,
    )
    assert first is not None
    assert first.socratic_question == "十格阵还空几格呢？"
    assert calls == ["slot-1", "slot-2"]

    # Budget is tiny ($0.00001), so after first call it should now be over budget and skip network
    second = adapter.complete_structured(
        tier="fast",
        system_prompt="sys",
        user_prompt="usr2",
        response_model=SampleHint,
    )
    assert second is None
    assert calls == ["slot-1", "slot-2"]


def test_sqlite_repo_explicit_profiles_tracks_mastery_and_resets_daily_timer(
    tmp_path: Path,
) -> None:
    repo = SQLiteLearnerRepository(db_path=tmp_path / "learning.db")
    assert repo.list_children("usr_test") == []
    sister_id = repo.create_child("usr_test", display_name="姐姐", age_years=6, mode="explorer").id
    brother_id = repo.create_child(
        "usr_test", display_name="弟弟", age_years=3.5, mode="director"
    ).id
    children = repo.list_children("usr_test")
    assert {c.id for c in children} == {sister_id, brother_id}

    sister = repo.get_child("usr_test", sister_id)
    brother = repo.get_child("usr_test", brother_id)
    assert sister.mode == "explorer"
    assert brother.mode == "director"

    # 3 consecutive first-try correct answers promote skill mastery level
    for _ in range(3):
        mastery = repo.record_attempt(
            "usr_test",
            LearningAttempt(
                child_id=sister_id,
                domain="math",
                skill_id="count_1_5",
                correct=True,
                attempt_number=1,
            ),
        )
    assert mastery.level >= 1
    assert not mastery.needs_review

    # 2 consecutive wrong attempts flag skill for review
    for attempt_no in (1, 2):
        mastery = repo.record_attempt(
            "usr_test",
            LearningAttempt(
                child_id=sister_id,
                domain="math",
                skill_id="make_ten_add",
                correct=False,
                attempt_number=attempt_no,
            ),
        )
    assert mastery.needs_review

    # Cross-day session timer isolation + parent PIN bonus unlock
    day1 = date(2026, 12, 7)
    day2 = date(2026, 12, 8)
    stats_day1 = repo.add_elapsed_seconds("usr_test", sister_id, 910, on_date=day1)
    assert stats_day1.elapsed_seconds == 910

    stats_day2 = repo.get_session_stats("usr_test", sister_id, on_date=day2)
    assert stats_day2.elapsed_seconds == 0

    assert not repo.grant_bonus_seconds(
        "usr_test", sister_id, pin="0000", bonus_seconds=300, on_date=day1
    )
    assert repo.grant_bonus_seconds(
        "usr_test", sister_id, pin="1234", bonus_seconds=300, on_date=day1
    )
    after_bonus = repo.get_session_stats("usr_test", sister_id, on_date=day1)
    assert after_bonus.bonus_seconds == 300

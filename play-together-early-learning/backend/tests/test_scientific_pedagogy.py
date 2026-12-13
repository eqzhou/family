"""Tests for evidence-based child development upgrades: ZPD, growth mindset, eye-care & 5-domain balance."""

from __future__ import annotations

from datetime import date
from pathlib import Path

from auth_api_support import accounts, add_child
from early_learning.agents.tutor_agents import MathCoachAgent, PlannerAgent
from early_learning.curriculum.catalog import MATH_SKILLS_BY_STAGE, VOCAB_BY_ID
from early_learning.curriculum.pedagogy import (
    age_stage_ceilings,
    recommended_daily_limit_seconds,
)
from early_learning.english_engine.generator import build_english_activity
from early_learning.english_engine.vocabulary import WordSelection, to_vocab_dto
from early_learning.math_engine.generator import build_problem, grade_math
from qinzi_hub.domain.models import ChildProfile, EarnedSticker, LearningAttempt, MasteryRecord
from qinzi_hub.gateway.mock_gateway import DeterministicMockAdapter
from qinzi_hub.repository.sqlite_conn import open_sqlite_connection
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.safety.guardrails import evaluate_time_gate, sanitize_tutor_hint
from qinzi_hub.time_utils import app_today


class _OfflineGateway(DeterministicMockAdapter):
    def complete_structured(self, **kwargs):  # type: ignore[override]
        return None


def test_age_calibrated_zpd_ceilings_and_consolidation_gate() -> None:
    planner = PlannerAgent()
    assert age_stage_ceilings(3.5) == ("M0", "E1")
    assert age_stage_ceilings(5.0) == ("M2", "E2")
    assert age_stage_ceilings(6.0) == ("M3", "E3")
    assert recommended_daily_limit_seconds(3.5) == 900
    assert recommended_daily_limit_seconds(6.0) == 1200

    m0_mastered = [
        MasteryRecord(child_id="b1", domain="math", skill_id=sid, level=2)
        for sid in MATH_SKILLS_BY_STAGE["M0"]
    ]
    toddler = ChildProfile(
        id="b1",
        display_name="弟弟",
        age_years=3.5,
        mode="director",
        avatar_emoji="🐣",
        math_stage="M0",
        english_stage="E0",
    )
    # 3.5yo is protected from premature auto-promotion into abstract M1 arithmetic
    assert planner.compute_stage_upgrades(toddler, m0_mastered)[0] == "M0"

    # Parent manual override to M2 is respected and never auto-downgraded
    parent_overridden = toddler.model_copy(update={"math_stage": "M2"})
    assert planner.compute_stage_upgrades(parent_overridden, m0_mastered)[0] == "M2"

    # 6yo with unconsolidated struggle in current stage holds promotion until consolidated
    older = ChildProfile(
        id="s1",
        display_name="姐姐",
        age_years=6.0,
        mode="explorer",
        avatar_emoji="🌟",
        math_stage="M0",
        english_stage="E0",
    )
    m0_with_struggle = [
        *m0_mastered[:-1],
        MasteryRecord(
            child_id="s1",
            domain="math",
            skill_id=MATH_SKILLS_BY_STAGE["M0"][-1],
            level=0,
            wrong_streak=2,
            needs_review=True,
        ),
    ]
    assert planner.compute_stage_upgrades(older, m0_with_struggle)[0] == "M0"
    assert planner.compute_stage_upgrades(older, m0_mastered)[0] == "M1"


def test_zpd_frustration_guard_injects_confidence_anchor_when_all_slots_struggled() -> None:
    today = date(2026, 12, 12)
    mastery = [
        MasteryRecord(
            child_id="s1",
            domain="math",
            skill_id="count_6_10",
            level=0,
            wrong_streak=2,
            needs_review=True,
            total_attempts=3,
            last_practiced="2026-12-12T09:00:00+08:00",
        ),
        MasteryRecord(
            child_id="s1",
            domain="math",
            skill_id="bonds_5",
            level=0,
            wrong_streak=2,
            needs_review=True,
            total_attempts=3,
            last_practiced="2026-12-12T09:00:00+08:00",
        ),
        MasteryRecord(
            child_id="s1",
            domain="math",
            skill_id="bonds_10",
            level=0,
            wrong_streak=3,
            needs_review=True,
            total_attempts=4,
            last_practiced="2026-12-12T09:00:00+08:00",
        ),
        MasteryRecord(
            child_id="s1",
            domain="math",
            skill_id="add_sub_10",
            level=2,
            streak=1,
            wrong_streak=0,
            needs_review=False,
            total_attempts=6,
            last_practiced="2026-12-11T09:00:00+08:00",
        ),
    ]
    chosen = PlannerAgent().select_today_math_skills("M1", mastery, count=3, as_of=today)
    assert len(chosen) == 3
    assert chosen[-1] == "add_sub_10"


def test_productive_struggle_clears_needs_review_and_misconception_scaffolds(
    tmp_path: Path,
) -> None:
    repo = SQLiteLearnerRepository(tmp_path / "pedagogy.db")
    cid = repo.create_child("u1", display_name="姐姐", age_years=6.0, mode="explorer").id

    # Two wrong attempts trigger needs_review
    for att in (1, 2):
        rec = repo.record_attempt(
            "u1",
            LearningAttempt(
                child_id=cid, domain="math", skill_id="bonds_10", correct=False, attempt_number=att
            ),
        )
    assert rec.needs_review is True

    # Attempt 3 (guided worked demo) even if marked correct would NOT clear needs_review,
    # whereas self-correcting on attempt 2 DOES clear needs_review!
    rec_att2 = repo.record_attempt(
        "u1",
        LearningAttempt(
            child_id=cid, domain="math", skill_id="bonds_10", correct=True, attempt_number=2
        ),
    )
    assert rec_att2.needs_review is False
    assert rec_att2.wrong_streak == 0

    # Diagnostic misconception hint distinguishes off-by-one vs tens-place slip
    prob = build_problem("make_ten_add", seed=11)
    expected = int(prob.expected_answer)
    off_one = grade_math(prob, expected - 1)
    assert off_one.misconception_tag == "off_by_one_counting"
    coach = MathCoachAgent(_OfflineGateway())
    child = repo.get_child("u1", cid)
    hint1 = coach.generate_socratic_hint(
        prob,
        str(expected - 1),
        1,
        child,
        misconception_tag=off_one.misconception_tag,
    )
    assert "一个一个数" in hint1


def test_cvc_blend_prioritizes_child_known_or_target_oral_vocabulary() -> None:
    word_sel = WordSelection(
        target_words=[to_vocab_dto(VOCAB_BY_ID["apple"]), to_vocab_dto(VOCAB_BY_ID["milk"])],
        review_word_ids=["apple"],
        new_word_ids=["milk"],
    )
    act = build_english_activity(
        "cvc_blend",
        word_sel,
        seed=3,
        known_word_ids={"dog", "apple"},
    )
    assert act.cvc_target is not None
    assert act.cvc_target.id == "dog"


def test_wind_down_time_gate_and_whole_child_five_domain_weekly_api(tmp_path: Path) -> None:
    wind = evaluate_time_gate(elapsed_seconds=810, limit_seconds=900, bonus_seconds=0)
    assert wind.locked is False
    assert wind.is_wind_down is True
    assert "收好尾" in wind.message

    _, _, bob, _, member, _ = accounts(tmp_path)
    child_id = add_child(bob)
    today = app_today()
    repo = SQLiteLearnerRepository(tmp_path / "api.db")
    repo.add_elapsed_seconds(member["id"], child_id, 1000, on_date=today)

    # Initially: >=15m screen time with 0 offline habits triggers screen-to-outdoor balance advice
    w1 = bob.get(f"/api/parent/children/{child_id}/weekly-summary").json()
    assert len(w1["developmental_domains"]) == 5
    assert "动静结合" in w1["balance_tip_zh"]

    # Record artwork + outdoor habit check-in + growth milestone -> lights up art, social, health!
    repo.save_sticker(
        member["id"],
        EarnedSticker(
            id="stk-1",
            child_id=child_id,
            english_phrase="red apple",
            icon_key="apple",
            color_hex="#EF4444",
            created_at=f"{today.isoformat()}T10:00:00+08:00",
        ),
    )
    overview = bob.get(f"/api/family-moments/{child_id}").json()
    outdoor_habit = next(h for h in overview["habits"] if "户外" in h["title_zh"])
    assert (
        bob.post(
            f"/api/family-moments/{child_id}/checkins",
            json={"habit_id": outdoor_habit["id"], "note_zh": "公园捡松果"},
        ).status_code
        == 200
    )
    with open_sqlite_connection(tmp_path / "api.db") as conn:
        conn.execute(
            """INSERT INTO mastery
            (user_id, child_id, domain, skill_id, level, total_attempts, correct_attempts, last_practiced)
            VALUES (?, ?, 'math', 'count_1_5', 1, 3, 3, ?)""",
            (member["id"], child_id, f"{today.isoformat()}T11:00:00+08:00"),
        )

    w2 = bob.get(f"/api/parent/children/{child_id}/weekly-summary").json()
    by_key = {d["domain_key"]: d for d in w2["developmental_domains"]}
    assert by_key["science_math"]["active"] is True
    assert by_key["art_creation"]["active"] is True
    assert by_key["social_habits"]["active"] is True
    assert by_key["health_outdoor"]["active"] is True
    assert "五维点亮" in w2["share_text_zh"]


def test_flash_subitize_covers_1_to_6_and_avoids_adjacent_repeats(tmp_path: Path) -> None:
    seen_totals: set[str] = set()
    for seed in range(120):
        prob = build_problem("flash_subitize", difficulty=1, seed=seed)
        seen_totals.add(prob.expected_answer)
        if prob.expected_answer == "1":
            sanitized = sanitize_tutor_hint(
                prob.socratic_hints[0],
                set(prob.forbidden_spoiler_tokens),
                attempt_number=1,
                fallback_hint=prob.socratic_hints[1],
            )
            assert sanitized == prob.socratic_hints[0]
    assert seen_totals == {"1", "2", "3", "4", "5", "6"}

    _, _, bob, _, _, _ = accounts(tmp_path)
    child_id = add_child(bob)
    prev_ans, prev_icon = "", ""
    for _ in range(16):
        res = bob.get(
            f"/api/math-labs/{child_id}/challenge",
            params={
                "lab": "flash",
                "difficulty": 1,
                "exclude_answer": prev_ans,
                "exclude_icon": prev_icon,
            },
        )
        assert res.status_code == 200
        prob = res.json()
        if prev_ans:
            assert prob["expected_answer"] != prev_ans
            assert prob["visual_spec"]["icon_key"] != prev_icon
        prev_ans = prob["expected_answer"]
        prev_icon = prob["visual_spec"]["icon_key"]



def test_listen_pick_always_offers_three_distinct_pictures() -> None:
    for ids in (["goat", "ram", "kid"], ["cat", "kit", "dog"], ["apple"]):
        words = WordSelection(
            target_words=[to_vocab_dto(VOCAB_BY_ID[key]) for key in ids],
            review_word_ids=[],
            new_word_ids=ids,
        )
        for index, target in enumerate(ids):
            activity = build_english_activity("listen_pick", words, focus_index=index, seed=index)
            assert activity.answer_word_id == target
            assert sum(card.id == target for card in activity.options) == 1
            assert len({card.icon_key for card in activity.options}) == len(activity.options) == 3

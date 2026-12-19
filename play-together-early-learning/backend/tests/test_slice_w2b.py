"""Slice W2B verification tests: 100+ vocab, Theater branching/collections & Director English."""

from __future__ import annotations

from pathlib import Path

from auth_test_support import authenticated_client
from auth_test_support import create_seeded_app as create_app
from early_learning.curriculum.catalog import CORE_VOCAB, VOCAB_BY_ID
from early_learning.english_engine.director_english_deck import (
    sample_living_room_english_cards,
    swap_one_living_room_english_card,
)
from early_learning.english_engine.phonics_data import build_contextual_listen_sentence
from early_learning.english_engine.roleplay_theater import evaluate_roleplay_turn
from qinzi_hub.gateway.mock_gateway import DeterministicMockAdapter
from qinzi_hub.repository.schema import CHILD_OWNED_TABLES


def test_vocab_expansion_and_visual_disambiguation(tmp_path: Path) -> None:
    assert len(CORE_VOCAB) >= 100
    categories = {w.category for w in CORE_VOCAB}
    assert {"family", "body", "weather", "feeling", "home"}.issubset(categories)
    assert VOCAB_BY_ID["queen"].category != "body"
    assert VOCAB_BY_ID["nose"].category == "body"
    assert VOCAB_BY_ID["mom"].category == "family"

    e3_colors = {w.color_hex for w in CORE_VOCAB if w.stage == "E3"}
    assert len(e3_colors) >= 8
    assert len({VOCAB_BY_ID[w].badge_emoji for w in ("cup", "mug", "sip")}) == 3
    assert VOCAB_BY_ID["cat"].badge_emoji != VOCAB_BY_ID["kit"].badge_emoji
    assert all(VOCAB_BY_ID[w].badge_emoji for w in ("cup", "mug", "sip", "cat", "kit"))

    for cat, word in (
        ("family", "mom"),
        ("body", "eye"),
        ("weather", "rain"),
        ("feeling", "happy"),
        ("home", "book"),
    ):
        sent = build_contextual_listen_sentence(word, cat, 0)
        assert word in sent

    app = create_app(db_path=tmp_path / "vocab.db", gateway=DeterministicMockAdapter(), access_passcode="")
    client = authenticated_client(app)
    res = client.get("/api/vocab/sister")
    assert res.status_code == 200
    items = res.json()["words"]
    assert len(items) >= 100
    mug = next(x for x in items if x["id"] == "mug")
    assert mug["badge_emoji"] == "☕"
    assert "mug" in mug["example_sentence_en"]


def test_theater_stage_adaptation_branching_role_swap_and_collection(tmp_path: Path) -> None:
    assert "theater_collections" in CHILD_OWNED_TABLES

    class _PromptCaptureGateway(DeterministicMockAdapter):
        def __init__(self) -> None:
            super().__init__()
            self.prompts: list[str] = []

        def complete_structured(self, *, tier, system_prompt, user_prompt, response_model):  # type: ignore[override]
            _ = (tier, user_prompt, response_model)
            self.prompts.append(system_prompt)
            return None

    gw = _PromptCaptureGateway()
    r_e0 = evaluate_roleplay_turn(
        gateway=gw,
        scenario_id="fruit_shop",
        child_utterance="red apple",
        child_name="Brother",
        act_number=1,
        child_age_years=3.5,
        english_stage="E0",
    )
    assert "2-4 words" in gw.prompts[-1]
    assert len(r_e0.recast_sentence_en.split()) <= 4

    r_e3 = evaluate_roleplay_turn(
        gateway=gw,
        scenario_id="fruit_shop",
        child_utterance="Two strawberries, please!",
        child_name="Sister",
        act_number=1,
        child_age_years=6.0,
        english_stage="E3",
        prior_choices=["red apple"],
    )
    assert "6-10 words" in gw.prompts[-1]
    assert "red apple" in gw.prompts[-1].lower()
    assert "strawberr" in r_e3.next_prompt_en.lower()
    assert "strawberry" in r_e3.matched_vocab_ids

    app = create_app(db_path=tmp_path / "theater.db", gateway=DeterministicMockAdapter(), access_passcode="")
    client = authenticated_client(app)

    scenarios = client.get("/api/english/roleplay/scenarios").json()["scenarios"]
    assert len(scenarios) == 9
    assert sum(1 for sc in scenarios if sc["category_tag"] == "睡前晚安") == 2

    # Role swap opening + custom scenario
    swap_open = client.get("/api/english/roleplay/scenarios/fruit_shop/role-swap-opening")
    assert swap_open.status_code == 200
    assert len(swap_open.json()["quick_replies"]) == 4

    custom_res = client.post(
        "/api/english/roleplay/custom",
        json={"hero_icon": "dino", "setting_theme": "meadow", "goal_key": "picnic"},
    )
    assert custom_res.status_code == 200
    custom_sc = custom_res.json()["scenario"]
    assert len(custom_sc["acts"]) == 3

    # Run all 3 acts in role-swap mode and verify collection persistence + vocab sync
    for act_num, line in ((1, "Welcome, my friend!"), (2, "Here is a red apple!"), (3, "Thank you for coming!")):
        turn = client.post(
            "/api/english/sister/roleplay/reply",
            json={
                "scenario_id": "fruit_shop",
                "child_utterance": line,
                "act_number": act_num,
                "prior_choices": ["red apple"] if act_num > 1 else [],
                "role_swap": True,
                "collected_props": ["apple"] if act_num >= 2 else [],
            },
        )
        assert turn.status_code == 200

    col_res = client.get("/api/theater/sister/collection")
    assert col_res.status_code == 200
    col = col_res.json()
    assert "fruit_shop" in col["completed_show_ids"]
    assert col["role_swap_count"] == 1
    assert col["total_plays"] == 1
    assert len(col["unlocked_badges"]) == 1
    assert len(col["recent_playbills"]) == 1

    # Complete custom scenario
    c_turn = client.post(
        "/api/english/sister/roleplay/reply",
        json={
            "scenario_id": custom_sc["id"],
            "child_utterance": "Thank you, Dodo!",
            "act_number": 3,
            "custom_scenario": custom_sc,
        },
    )
    assert c_turn.status_code == 200
    assert custom_sc["id"] in c_turn.json()["collection"]["completed_show_ids"]

    # Matched vocab ("apple") synced to vocab wall exposure
    apple_item = next(w for w in client.get("/api/vocab/sister").json()["words"] if w["id"] == "apple")
    assert apple_item["practiced_count"] >= 1


def test_director_english_scene_filter_due_injection_and_swap(tmp_path: Path) -> None:
    bedtime_cards = sample_living_room_english_cards(
        scene="bedtime",
        english_stage="E2",
        due_word_ids=["rain", "happy"],
        count=2,
        seed=5,
    )
    assert all(c.scene_tag == "bedtime" for c in bedtime_cards)
    assert all(c.related_vocab_ids for c in bedtime_cards)

    hunt_cards = sample_living_room_english_cards(
        scene="hunt",
        english_stage="E2",
        due_word_ids=["shoe"],
        count=1,
        seed=3,
    )
    assert "shoe" in hunt_cards[0].spoken_english_cue.lower()
    assert "shoe" in hunt_cards[0].related_vocab_ids

    app = create_app(db_path=tmp_path / "dir_en.db", gateway=DeterministicMockAdapter(), access_passcode="")
    client = authenticated_client(app)
    sess = client.post(
        "/api/sessions/start",
        json={"child_id": "brother", "track": "english", "resume": False, "scene": "food"},
    )
    assert sess.status_code == 200
    body = sess.json()
    step0 = body["steps"][0]
    old_title = step0["director_card"]["title_zh"]
    swap = client.post(
        f"/api/sessions/{body['session_id']}/steps/{step0['step_id']}/swap",
        json={"scene": "food", "exclude_titles": [old_title]},
    )
    assert swap.status_code == 200
    new_card = swap.json()["director_card"]
    assert new_card["domain"] == "english"
    assert new_card["title_zh"] != old_title


def test_food_swap_relaxes_history_before_visible_cards() -> None:

    cards = sample_living_room_english_cards(scene="food", count=20, seed=8)
    titles = [card.title_zh for card in cards]
    assert len(titles) >= 4
    for current in titles[:-1]:
        replacement = swap_one_living_room_english_card(
            scene="food", current_title=current, visible_titles=titles[:-1], exclude_titles=titles,
        )
        assert replacement.title_zh == titles[-1]
        assert swap_one_living_room_english_card(
            scene="food", current_title=current, visible_titles=titles, exclude_titles=titles,
        ).title_zh != current

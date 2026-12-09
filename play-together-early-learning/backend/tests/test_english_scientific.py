"""Tests for the scientific English upgrade: Phonics phonemes, 18-card Brother deck & Forest Theater."""

from __future__ import annotations

from pathlib import Path

from early_learning.api.app import create_app
from early_learning.api.schemas import ALLOWED_TTS_VOICES
from early_learning.english_engine.director_english_deck import (
    _LIVING_ROOM_ENGLISH_DECK,
    sample_living_room_english_cards,
)
from early_learning.english_engine.generator import (
    build_english_activity,
    select_i_plus_one_words,
)
from early_learning.english_engine.phonics_data import (
    PHONICS_LETTER_SOUND_TTS,
    build_contextual_listen_sentence,
    build_cvc_phonics_spoken,
)
from fastapi.testclient import TestClient
from qinzi_hub.gateway.mock_gateway import DeterministicMockAdapter


def test_phonics_letter_sounds_cover_all_26_and_avoid_letter_names() -> None:
    assert len(PHONICS_LETTER_SOUND_TTS) == 26
    spoken = build_cvc_phonics_spoken(("c", "a", "t"), "cat")
    assert spoken == "kuh... ah... tuh... cat!"

    words = select_i_plus_one_words(set(), stage="E0", count=4, seed=7)
    cvc_act = build_english_activity("cvc_blend", words, seed=7)
    assert "..." in cvc_act.spoken_english
    assert cvc_act.answer_word_id in cvc_act.spoken_english

    ctx_sentence = build_contextual_listen_sentence("frog", "animal", variant_idx=0)
    assert "frog" in ctx_sentence and len(ctx_sentence.split()) >= 5


def test_brother_18_card_living_room_english_deck_sampling() -> None:
    assert len(_LIVING_ROOM_ENGLISH_DECK) == 18
    cards = sample_living_room_english_cards(known_word_ids={"red"}, interests=["小恐龙"], seed=42)
    assert len(cards) == 3
    assert len({c.skill_id for c in cards}) == 3
    assert all(c.domain == "english" and c.spoken_english_cue for c in cards)
    assert any("小恐龙" in c.parent_script_zh for c in cards)


def test_forest_theater_and_english_lab_api_endpoints(tmp_path: Path) -> None:
    app = create_app(
        db_path=tmp_path / "english.db",
        gateway=DeterministicMockAdapter(),
        access_passcode="",
    )
    client = TestClient(app)

    res_list = client.get("/api/english/roleplay/scenarios")
    assert res_list.status_code == 200
    scenarios = res_list.json()["scenarios"]
    assert len(scenarios) == 8
    illustrations_dir = (
        Path(__file__).resolve().parents[2] / "web" / "public" / "illustrations"
    )
    for sc in scenarios:
        assert len(sc["acts"]) == 3
        assert sc["host_voice"] in ALLOWED_TTS_VOICES
        assert sc["co_star_voice"] in ALLOWED_TTS_VOICES
        assert (illustrations_dir / f"{sc['host_icon']}.webp").is_file()
        assert (illustrations_dir / f"{sc['co_star_icon']}.webp").is_file()
        for act in sc["acts"]:
            assert len(act["quick_replies"]) == 4
            for qr in act["quick_replies"]:
                assert (illustrations_dir / f"{qr['icon_key']}.webp").is_file()
                assert (illustrations_dir / f"{qr['prop_icon']}.webp").is_file()

    # Full 3-act progression + Encore improvisation
    act1 = client.post(
        "/api/english/sister/roleplay/reply",
        json={"scenario_id": "fruit_shop", "child_utterance": "red apple", "act_number": 1},
    )
    assert act1.status_code == 200
    body = act1.json()
    assert "red apple" in body["reply"]["recast_sentence_en"].lower()
    assert body["reply"]["stage_prop_icon"] == "apple"
    assert body["reply"]["next_act_number"] == 2
    assert body["reply"]["show_completed"] is False
    assert body["mastery"]["skill_id"] == "roleplay_theater"

    act2 = client.post(
        "/api/english/sister/roleplay/reply",
        json={
            "scenario_id": "fruit_shop",
            "child_utterance": "Milk for my family!",
            "act_number": 2,
            "history": [{"role": "child", "text": "red apple"}],
        },
    )
    assert act2.status_code == 200
    r2 = act2.json()["reply"]
    assert r2["next_act_number"] == 3
    assert r2["stage_prop_icon"] == "milk"
    assert r2["co_star_line_en"] != ""
    assert r2["show_completed"] is False

    act3 = client.post(
        "/api/english/sister/roleplay/reply",
        json={"scenario_id": "fruit_shop", "child_utterance": "Thank you, Benny!", "act_number": 3},
    )
    assert act3.status_code == 200
    r3 = act3.json()["reply"]
    assert r3["show_completed"] is True
    assert r3["host_emotion"] == "proud"

    encore = client.post(
        "/api/english/sister/roleplay/reply",
        json={
            "scenario_id": "dino_picnic",
            "child_utterance": "I see a watermelon!",
            "act_number": 4,
        },
    )
    assert encore.status_code == 200
    r4 = encore.json()["reply"]
    assert r4["show_completed"] is False
    assert r4["next_act_number"] == 4
    assert r4["stage_prop_icon"] == "watermelon"

    # Unknown child or unknown scenario -> 404
    assert (
        client.post(
            "/api/english/ghost/roleplay/reply",
            json={"scenario_id": "fruit_shop", "child_utterance": "apple"},
        ).status_code
        == 404
    )
    assert (
        client.post(
            "/api/english/sister/roleplay/reply",
            json={"scenario_id": "unknown_scene", "child_utterance": "apple"},
        ).status_code
        == 404
    )

    # Record phonics & toddler English lab practice
    res_lab = client.post(
        "/api/english/brother/lab/record",
        json={"skill_id": "toddler_en_chant", "correct": True, "detail_note": "chant_frog"},
    )
    assert res_lab.status_code == 200
    assert res_lab.json()["mastery"]["domain"] == "english"
    assert (
        client.post(
            "/api/english/ghost/lab/record",
            json={"skill_id": "phonemic_rhyme", "correct": True},
        ).status_code
        == 404
    )

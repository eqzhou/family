"""Tests for the scientific English upgrade: Phonics phonemes, 18-card Brother deck & Forest Theater."""

from __future__ import annotations

from pathlib import Path

from early_learning.api.app import create_app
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
    assert len(scenarios) == 4

    res_reply = client.post(
        "/api/english/sister/roleplay/reply",
        json={"scenario_id": "fruit_shop", "child_utterance": "red apple"},
    )
    assert res_reply.status_code == 200
    body = res_reply.json()
    assert "red apple" in body["reply"]["recast_sentence_en"].lower()
    assert body["mastery"]["skill_id"] == "roleplay_theater"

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

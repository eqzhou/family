"""Builds focused step sequences for Math-only, English-only, Storybook, or Mixed tracks."""

from __future__ import annotations

from early_learning.agents.tutor_agents import EnglishBuddyAgent, PlannerAgent
from early_learning.curriculum.catalog import VOCAB_BY_ID
from early_learning.english_engine.director_cards import build_director_cards
from early_learning.english_engine.generator import (
    build_english_activity,
    select_i_plus_one_words,
)
from early_learning.math_engine.generator import build_buggy_robot_case, build_problem
from early_learning.orchestrator.models import MissionStep, TrainingTrack
from qinzi_hub.domain.models import ChildProfile, MasteryRecord
from qinzi_hub.domain.spaced_repetition import prioritized_english_review_ids


def build_steps_for_track(
    *,
    child: ChildProfile,
    track: TrainingTrack,
    mastery: list[MasteryRecord],
    planner: PlannerAgent,
    english_buddy: EnglishBuddyAgent,
) -> tuple[list[MissionStep], list[str]]:
    """Construct steps and practiced English word IDs for the requested training track."""
    known_words = {m.skill_id for m in mastery if m.domain == "english" and m.level >= 1}
    due_words = prioritized_english_review_ids(mastery, allowed_vocab_ids=VOCAB_BY_ID)
    steps: list[MissionStep] = []

    # Standalone Storybook mode works identically for both Sister & Brother parent-child reading!
    if track == "storybook":
        word_sel = select_i_plus_one_words(
            known_words, stage=child.english_stage, count=4, due_word_ids=due_words
        )
        story_act = build_english_activity("micro_story", word_sel, child_name=child.display_name)
        story_pages = english_buddy.build_story_pages(word_sel, child)
        story_act.story_pages = story_pages
        story_act.spoken_english = " ".join(p.english_text for p in story_pages)
        story_act.answer_word_id = story_pages[0].highlight_word
        steps.append(
            MissionStep(step_id="step-0", index=0, kind="english", english_activity=story_act)
        )
        return steps, list(dict.fromkeys(p.highlight_word for p in story_pages))

    # Brother 3.5yo zero-screen Director mode (supports dedicated math, dedicated english, or mixed)
    if child.mode == "director":
        cards = build_director_cards(
            known_word_ids=known_words,
            math_stage=child.math_stage,
            interests=child.interests,
            track=track,
        )
        for idx, card in enumerate(cards):
            steps.append(
                MissionStep(
                    step_id=f"step-{idx}",
                    index=idx,
                    kind="director_card",
                    director_card=card,
                )
            )
        practiced_en = [c.skill_id for c in cards if c.domain == "english"]
        return steps, practiced_en

    # Introduce multi-step arithmetic audits only after picture-based M0 practice.
    if track == "math":
        math_skills = planner.select_today_math_skills(
            child.math_stage, mastery, count=4 if child.math_stage == "M0" else 3
        )
        for idx, m_skill in enumerate(math_skills):
            difficulty = 1 if child.math_stage == "M0" or idx < 2 else 2
            prob = build_problem(skill_id=m_skill, difficulty=difficulty)
            steps.append(
                MissionStep(step_id=f"step-{idx}", index=idx, kind="math", math_problem=prob)
            )
        if child.math_stage == "M0":
            return steps, []
        buggy = build_buggy_robot_case(skill_id=math_skills[0])
        steps.append(MissionStep(step_id="step-3", index=3, kind="buggy_robot", buggy_robot=buggy))
        return steps, []

    # Introduce letter blending at E2. Earlier sessions practice picture/sound matching.
    if track == "english":
        blend = child.english_stage in ("E2", "E3")
        listen_count = 3 if blend else 4
        word_sel = select_i_plus_one_words(
            known_words, stage=child.english_stage, count=listen_count, due_word_ids=due_words
        )
        for idx in range(4):
            kind = "cvc_blend" if blend and idx == 3 else "listen_pick"
            act = build_english_activity(
                kind,
                word_sel,
                child_name=child.display_name,
                focus_index=idx,
                known_word_ids=known_words,
            )
            steps.append(
                MissionStep(step_id=f"step-{idx}", index=idx, kind="english", english_activity=act)
            )
        return steps, list(dict.fromkeys(s.english_activity.answer_word_id for s in steps))

    # Legacy Mixed 5-step track
    math_skills = planner.select_today_math_skills(
        child.math_stage, mastery, count=3 if child.math_stage == "M0" else 2
    )
    for idx, m_skill in enumerate(math_skills):
        prob = build_problem(skill_id=m_skill, difficulty=1)
        steps.append(MissionStep(step_id=f"step-{idx}", index=idx, kind="math", math_problem=prob))

    if child.math_stage != "M0":
        buggy = build_buggy_robot_case(skill_id=math_skills[0])
        steps.append(MissionStep(step_id="step-2", index=2, kind="buggy_robot", buggy_robot=buggy))

    word_sel = select_i_plus_one_words(
        known_words, stage=child.english_stage, count=4, due_word_ids=due_words
    )
    eng_kind = "cvc_blend" if child.english_stage in ("E2", "E3") else "listen_pick"
    act1 = build_english_activity(
        eng_kind, word_sel, child_name=child.display_name, known_word_ids=known_words
    )
    steps.append(MissionStep(step_id="step-3", index=3, kind="english", english_activity=act1))

    story_act = build_english_activity("micro_story", word_sel, child_name=child.display_name)
    story_pages = english_buddy.build_story_pages(word_sel, child)
    story_act.story_pages = story_pages
    story_act.spoken_english = " ".join(p.english_text for p in story_pages)
    story_act.answer_word_id = story_pages[0].highlight_word
    steps.append(MissionStep(step_id="step-4", index=4, kind="english", english_activity=story_act))
    return steps, list(
        dict.fromkeys([act1.answer_word_id, *(p.highlight_word for p in story_pages)])
    )

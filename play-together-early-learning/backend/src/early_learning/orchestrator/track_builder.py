"""Builds focused step sequences for Math-only, English-only, Storybook, or Mixed tracks."""

from __future__ import annotations

from early_learning.agents.tutor_agents import EnglishBuddyAgent, PlannerAgent
from early_learning.english_engine.director_cards import build_director_cards
from early_learning.english_engine.generator import (
    build_english_activity,
    select_i_plus_one_words,
)
from early_learning.math_engine.generator import build_buggy_robot_case, build_problem
from early_learning.orchestrator.models import MissionStep, TrainingTrack
from qinzi_hub.domain.models import ChildProfile, MasteryRecord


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
    steps: list[MissionStep] = []

    # Standalone Storybook mode works identically for both Sister & Brother parent-child reading!
    if track == "storybook":
        word_sel = select_i_plus_one_words(known_words, stage=child.english_stage, count=4)
        story_act = build_english_activity("micro_story", word_sel, child_name=child.display_name)
        story_act.story_pages = english_buddy.build_story_pages(word_sel, child)
        steps.append(
            MissionStep(step_id="step-0", index=0, kind="english", english_activity=story_act)
        )
        return steps, [w.id for w in word_sel.target_words]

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

    # Sister Explorer mode: Dedicated MATH track (3 progressive math + 1 Buggy Robot AI audit)
    if track == "math":
        math_skills = planner.select_today_math_skills(child.math_stage, mastery, count=3)
        for idx, m_skill in enumerate(math_skills):
            prob = build_problem(skill_id=m_skill, difficulty=1 if idx < 2 else 2)
            steps.append(
                MissionStep(step_id=f"step-{idx}", index=idx, kind="math", math_problem=prob)
            )
        buggy = build_buggy_robot_case(skill_id=math_skills[0])
        steps.append(MissionStep(step_id="step-3", index=3, kind="buggy_robot", buggy_robot=buggy))
        return steps, []

    # Sister Explorer mode: Dedicated ENGLISH track (3 listen-pick picture cards + 1 CVC phonics blend)
    if track == "english":
        word_sel = select_i_plus_one_words(known_words, stage=child.english_stage, count=4)
        for idx in range(3):
            act = build_english_activity(
                "listen_pick",
                word_sel,
                child_name=child.display_name,
                focus_index=idx,
            )
            steps.append(
                MissionStep(step_id=f"step-{idx}", index=idx, kind="english", english_activity=act)
            )
        cvc_act = build_english_activity("cvc_blend", word_sel, child_name=child.display_name)
        steps.append(
            MissionStep(step_id="step-3", index=3, kind="english", english_activity=cvc_act)
        )
        return steps, [w.id for w in word_sel.target_words]

    # Legacy Mixed 5-step track
    math_skills = planner.select_today_math_skills(child.math_stage, mastery, count=2)
    for idx, m_skill in enumerate(math_skills):
        prob = build_problem(skill_id=m_skill, difficulty=1)
        steps.append(MissionStep(step_id=f"step-{idx}", index=idx, kind="math", math_problem=prob))

    buggy = build_buggy_robot_case(skill_id=math_skills[0])
    steps.append(MissionStep(step_id="step-2", index=2, kind="buggy_robot", buggy_robot=buggy))

    word_sel = select_i_plus_one_words(known_words, stage=child.english_stage, count=4)
    eng_kind = "cvc_blend" if child.english_stage in ("E2", "E3") else "listen_pick"
    act1 = build_english_activity(eng_kind, word_sel, child_name=child.display_name)
    steps.append(MissionStep(step_id="step-3", index=3, kind="english", english_activity=act1))

    story_act = build_english_activity("micro_story", word_sel, child_name=child.display_name)
    story_act.story_pages = english_buddy.build_story_pages(word_sel, child)
    steps.append(MissionStep(step_id="step-4", index=4, kind="english", english_activity=story_act))
    return steps, [w.id for w in word_sel.target_words]

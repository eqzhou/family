"""Builds focused step sequences for Math-only, English-only, Storybook, or Mixed tracks."""

from __future__ import annotations

from early_learning.agents.tutor_agents import EnglishBuddyAgent, PlannerAgent
from early_learning.curriculum.catalog import VOCAB_BY_ID
from early_learning.curriculum.interests import resolve_interest_icons
from early_learning.english_engine.director_cards import build_director_cards
from early_learning.english_engine.generator import (
    EnglishActivity,
    WordSelection,
    build_english_activity,
    select_i_plus_one_words,
)
from early_learning.math_engine.generator import build_buggy_robot_case, build_problem
from early_learning.orchestrator.models import MissionStep, TrainingTrack
from qinzi_hub.domain.models import ChildProfile, MasteryRecord
from qinzi_hub.domain.spaced_repetition import prioritized_english_review_ids


def _build_micro_story_activity(
    word_sel: WordSelection, child: ChildProfile, english_buddy: EnglishBuddyAgent
) -> EnglishActivity:
    story_act = build_english_activity("micro_story", word_sel, child_name=child.display_name)
    story_pages = english_buddy.build_story_pages(word_sel, child)
    story_act.story_pages = story_pages
    story_act.spoken_english = " ".join(p.english_text for p in story_pages)
    story_act.answer_word_id = story_pages[0].highlight_word
    return story_act


def build_steps_for_track(
    *,
    child: ChildProfile,
    track: TrainingTrack,
    mastery: list[MasteryRecord],
    planner: PlannerAgent,
    english_buddy: EnglishBuddyAgent,
    scene: str = "all",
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
        story_act = _build_micro_story_activity(word_sel, child, english_buddy)
        steps.append(
            MissionStep(step_id="step-0", index=0, kind="english", english_activity=story_act)
        )
        return steps, list(dict.fromkeys(p.highlight_word for p in story_act.story_pages))

    # Brother 3.5yo zero-screen Director mode (supports dedicated math, dedicated english, or mixed)
    if child.mode == "director":
        cards = build_director_cards(
            known_word_ids=known_words,
            math_stage=child.math_stage,
            english_stage=child.english_stage,
            due_word_ids=due_words,
            interests=child.interests,
            track=track,
            scene=scene,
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
    pref_icons = resolve_interest_icons(child.interests)
    if track == "math":
        math_mastery = {m.skill_id: m for m in mastery if m.domain == "math"}
        math_skills = planner.select_today_math_skills(
            child.math_stage, mastery, count=4 if child.math_stage == "M0" else 3
        )
        for idx, m_skill in enumerate(math_skills):
            pat_rec = math_mastery.get("pattern_ab")
            high_m0_pattern = m_skill == "pattern_ab" and pat_rec is not None and pat_rec.level >= 1
            difficulty = 2 if high_m0_pattern else (1 if child.math_stage == "M0" or idx < 2 else 2)
            prob = build_problem(skill_id=m_skill, difficulty=difficulty, preferred_icons=pref_icons)
            steps.append(
                MissionStep(step_id=f"step-{idx}", index=idx, kind="math", math_problem=prob)
            )
        if child.math_stage == "M0":
            return steps, []
        buggy = build_buggy_robot_case(skill_id=math_skills[0])
        steps.append(MissionStep(step_id="step-3", index=3, kind="buggy_robot", buggy_robot=buggy))
        return steps, []

    # Stage-aligned English track:
    # E0: 4 listen_pick; E1: 3 listen_pick + micro_story;
    # E2/E3: 2 listen_pick + cvc_blend + micro_story.
    if track == "english":
        stage = child.english_stage
        step_kinds: list[str]
        if stage == "E0":
            step_kinds = ["listen_pick", "listen_pick", "listen_pick", "listen_pick"]
            listen_count = 4
        elif stage == "E1":
            step_kinds = ["listen_pick", "listen_pick", "listen_pick", "micro_story"]
            listen_count = 3
        else:
            step_kinds = ["listen_pick", "listen_pick", "cvc_blend", "micro_story"]
            listen_count = 2

        word_sel = select_i_plus_one_words(
            known_words, stage=stage, count=max(3, listen_count), due_word_ids=due_words
        )
        # Ensure listen_pick steps always expose at least one new word when available.
        listen_focus_indices = list(range(listen_count))
        if word_sel.new_word_ids and listen_count < len(word_sel.target_words):
            new_idx = next(
                (i for i, w in enumerate(word_sel.target_words) if w.id in word_sel.new_word_ids),
                None,
            )
            if new_idx is not None and new_idx not in listen_focus_indices:
                listen_focus_indices[-1] = new_idx

        prev_option_ids: list[str] | None = None
        listen_pos = 0
        practiced_words: list[str] = []
        for idx, kind in enumerate(step_kinds):
            if kind == "micro_story":
                act = _build_micro_story_activity(word_sel, child, english_buddy)
                practiced_words.extend(p.highlight_word for p in act.story_pages)
            elif kind == "cvc_blend":
                act = build_english_activity(
                    "cvc_blend",
                    word_sel,
                    child_name=child.display_name,
                    focus_index=idx,
                    known_word_ids=known_words,
                    stage=stage,
                )
                practiced_words.append(act.answer_word_id)
            else:
                focus_idx = listen_focus_indices[listen_pos]
                listen_pos += 1
                act = build_english_activity(
                    "listen_pick",
                    word_sel,
                    child_name=child.display_name,
                    focus_index=focus_idx,
                    known_word_ids=known_words,
                    stage=stage,
                    avoid_option_ids=prev_option_ids,
                )
                prev_option_ids = [opt.id for opt in act.options]
                practiced_words.append(act.answer_word_id)
            steps.append(
                MissionStep(step_id=f"step-{idx}", index=idx, kind="english", english_activity=act)
            )
        return steps, list(dict.fromkeys(practiced_words))

    # Legacy Mixed 5-step track
    math_skills = planner.select_today_math_skills(
        child.math_stage, mastery, count=3 if child.math_stage == "M0" else 2
    )
    for idx, m_skill in enumerate(math_skills):
        prob = build_problem(skill_id=m_skill, difficulty=1, preferred_icons=pref_icons)
        steps.append(MissionStep(step_id=f"step-{idx}", index=idx, kind="math", math_problem=prob))

    if child.math_stage != "M0":
        buggy = build_buggy_robot_case(skill_id=math_skills[0])
        steps.append(MissionStep(step_id="step-2", index=2, kind="buggy_robot", buggy_robot=buggy))

    word_sel = select_i_plus_one_words(
        known_words, stage=child.english_stage, count=4, due_word_ids=due_words
    )
    eng_kind = "cvc_blend" if child.english_stage in ("E2", "E3") else "listen_pick"
    act1 = build_english_activity(
        eng_kind,
        word_sel,
        child_name=child.display_name,
        known_word_ids=known_words,
        stage=child.english_stage,
    )
    steps.append(MissionStep(step_id="step-3", index=3, kind="english", english_activity=act1))

    story_act = _build_micro_story_activity(word_sel, child, english_buddy)
    steps.append(MissionStep(step_id="step-4", index=4, kind="english", english_activity=story_act))
    return steps, list(
        dict.fromkeys([act1.answer_word_id, *(p.highlight_word for p in story_act.story_pages)])
    )

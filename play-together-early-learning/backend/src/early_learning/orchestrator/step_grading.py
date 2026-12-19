"""Grade a mission step and persist its mastery outcome."""

import re

from early_learning.agents.tutor_agents import MathCoachAgent
from early_learning.curriculum.catalog import VOCAB_BY_ID
from early_learning.curriculum.pedagogy import build_growth_mindset_praise
from early_learning.math_engine.generator import grade_math
from early_learning.orchestrator.models import (
    InvalidDirectorOutcome,
    MissionSession,
    MissionStep,
    StepSubmissionResult,
)
from qinzi_hub.domain.models import LearningAttempt, SubjectDomain
from qinzi_hub.gateway.llm_gateway import LLMGateway
from qinzi_hub.repository.sqlite_repo import LearnerRepository


def grade_step(
    repo: LearnerRepository,
    gateway: LLMGateway,
    user_id: str,
    session: MissionSession,
    struggles: list[str],
    step: MissionStep,
    answer: str,
    attempt_number: int,
) -> StepSubmissionResult:
    director_outcome = answer.strip().lower()
    if step.kind == "director_card" and director_outcome not in ("done", "assisted"):
        if director_outcome != "retry":
            raise InvalidDirectorOutcome("请选择独立搞定、一起完成或先跳过")
        step.completed = True
        step.outcome = "skipped"
        return StepSubmissionResult(
            correct=False,
            step_completed=True,
            session_completed=all(s.completed for s in session.steps),
            coach_feedback_zh="这张先放一放，想玩时再试。",
        )

    child = repo.get_child(user_id, session.child_id)
    correct = False
    feedback_zh = ""
    replay_en = ""
    domain: SubjectDomain = "math"
    skill_id = "count_1_5"

    if step.kind == "math" and step.math_problem is not None:
        prob = step.math_problem
        domain, skill_id = "math", prob.skill_id
        outcome = grade_math(prob, answer)
        correct = outcome.correct
        if correct:
            feedback_zh = build_growth_mindset_praise(
                "math", prob.skill_id, attempt_number, outcome.default_hint_zh
            )
        else:
            if skill_id not in struggles:
                struggles.append(skill_id)
            feedback_zh = MathCoachAgent(gateway).generate_socratic_hint(
                prob,
                answer,
                attempt_number,
                child,
                misconception_tag=outcome.misconception_tag,
            )
    elif step.kind == "buggy_robot" and step.buggy_robot is not None:
        buggy = step.buggy_robot
        domain, skill_id = "ai_literacy", "buggy_robot_audit"
        correct = str(answer).strip() == str(buggy.buggy_step_index)
        feedback_zh = (
            buggy.explain_fix_zh
            if correct or attempt_number >= 3
            else "再仔细看看每一步的算式哦！波波在哪一步算错啦？"
        )
    elif step.kind == "english" and step.english_activity is not None:
        act = step.english_activity
        domain, skill_id = "english", act.answer_word_id
        if act.kind in ("micro_story", "magic_canvas"):
            skill_id = act.kind
            correct = True
            feedback_zh = "有声小绘本共读完成！耳朵和嘴巴都越来越灵啦 🌟"
            replay_en = "Great job!"
        else:
            norm = answer.strip().lower()
            target_word = act.answer_word_id.lower()
            correct = norm == target_word or bool(re.search(rf"\b{re.escape(target_word)}\b", norm))
            replay_en = act.answer_word_id
            if act.kind == "cvc_blend":
                skill_id = "cvc_word_family"
            if correct:
                feedback_zh = build_growth_mindset_praise("english", act.kind, attempt_number)
            elif attempt_number >= 3:
                feedback_zh = (
                    "看看这张图，一起跟着读一遍吧。"
                    if act.kind == "listen_pick"
                    else "听听这个词，想跟读就跟着读。"
                )
            elif act.kind == "cvc_blend":
                feedback_zh = "点一点字母，听听每个音，再连起来试试。"
            else:
                feedback_zh = "再听一遍，找找对应的图画吧。"
    elif step.kind == "director_card" and step.director_card is not None:
        card = step.director_card
        domain, skill_id = card.domain, card.skill_id
        if director_outcome == "assisted":
            correct = False
            feedback_zh = f"和{child.display_name}一起玩完啦！已记为温柔巩固项，下次再来玩一次～"
        else:
            correct = True
            feedback_zh = f"已记录{child.display_name}独立搞定实景互动！一起击个掌吧！"

    mastery = repo.record_attempt(
        user_id,
        LearningAttempt(
            child_id=child.id,
            domain=domain,
            skill_id=skill_id,
            correct=correct,
            attempt_number=attempt_number,
        ),
    )
    # CVC blending also advances the underlying vocabulary word's mastery & spaced repetition.
    if (
        step.kind == "english"
        and step.english_activity is not None
        and step.english_activity.kind == "cvc_blend"
        and step.english_activity.answer_word_id.lower() in VOCAB_BY_ID
    ):
        repo.record_attempt(
            user_id,
            LearningAttempt(
                child_id=child.id,
                domain="english",
                skill_id=step.english_activity.answer_word_id.lower(),
                correct=correct,
                attempt_number=attempt_number,
                detail_note="cvc_blend",
            ),
        )
    step.attempt_count = attempt_number
    if step.kind == "director_card" and director_outcome == "assisted":
        step.completed = True
        step.outcome = "guided"
    elif correct or attempt_number >= 3:
        step.completed = True
        step.outcome = "correct" if correct else "guided"

    all_done = all(s.completed for s in session.steps)
    return StepSubmissionResult(
        correct=correct,
        step_completed=step.completed,
        session_completed=all_done,
        coach_feedback_zh=feedback_zh,
        spoken_english_replay=replay_en,
        updated_mastery=mastery,
    )

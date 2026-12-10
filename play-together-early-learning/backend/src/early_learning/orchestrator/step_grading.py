"""Grade a mission step and persist its mastery outcome."""

import re

from early_learning.agents.tutor_agents import MathCoachAgent
from early_learning.math_engine.generator import grade_math
from early_learning.orchestrator.models import MissionSession, MissionStep, StepSubmissionResult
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
            feedback_zh = f"太棒啦！{outcome.default_hint_zh}"
        else:
            if skill_id not in struggles:
                struggles.append(skill_id)
            feedback_zh = MathCoachAgent(gateway).generate_socratic_hint(
                prob, answer, attempt_number, child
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
            feedback_zh = (
                f"Bingo! Awesome {act.answer_word_id}!"
                if correct
                else "再点一下喇叭听听发音，找找对应的图画朋友吧！"
            )
    elif step.kind == "director_card" and step.director_card is not None:
        card = step.director_card
        domain, skill_id = card.domain, card.skill_id
        correct = answer.strip().lower() == "done"
        feedback_zh = (
            f"已记录{child.display_name}完成实景互动！一起击个掌吧！"
            if correct
            else "没关系，明天换个玩具再试一次！"
        )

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
    if correct or attempt_number >= 3 or step.kind == "director_card":
        step.completed = True

    all_done = all(s.completed for s in session.steps)
    return StepSubmissionResult(
        correct=correct,
        step_completed=step.completed,
        session_completed=all_done,
        coach_feedback_zh=feedback_zh,
        spoken_english_replay=replay_en,
        updated_mastery=mastery,
    )

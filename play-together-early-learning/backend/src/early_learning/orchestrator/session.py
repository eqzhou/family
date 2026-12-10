"""Facade orchestrating separated subject tracks, multi-agent feedback, and parent dashboard."""

from __future__ import annotations

import re
import threading
import uuid
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path

from early_learning.agents.tutor_agents import (
    EnglishBuddyAgent,
    MathCoachAgent,
    ParentCopilotAgent,
    PlannerAgent,
)
from early_learning.artwork import remove_owned_drawing_file
from early_learning.math_engine.generator import grade_math
from early_learning.orchestrator.models import (
    BootstrapDTO,
    MissionSession,
    MissionStep,
    ParentDashboardDTO,
    PrintableWorksheetDTO,
    StepSubmissionResult,
    TrainingTrack,
)
from early_learning.orchestrator.printable_and_stickers import (
    create_printable_worksheet,
    mint_magic_sticker,
)
from early_learning.orchestrator.track_builder import build_steps_for_track
from qinzi_hub.domain.models import (
    AgeInteractionMode,
    ChildProfile,
    EarnedSticker,
    LearningAttempt,
    SubjectDomain,
    TimeGateState,
)
from qinzi_hub.gateway.llm_gateway import LLMGateway
from qinzi_hub.repository.sqlite_repo import LearnerRepository
from qinzi_hub.safety.guardrails import evaluate_time_gate


@dataclass
class _ActiveMission:
    user_id: str
    session: MissionSession
    words: list[str]
    struggles: list[str] = field(default_factory=list)
    attempts: dict[str, dict[tuple[int, str], StepSubmissionResult]] = field(default_factory=dict)
    lock: threading.Lock = field(default_factory=threading.Lock)


class LearningSessionOrchestrator:
    """Narrow orchestration facade consumed by the FastAPI transport layer."""

    def __init__(
        self,
        repo: LearnerRepository,
        gateway: LLMGateway,
        drawings_dir: Path | None = None,
        gateway_for_user: Callable[[str], LLMGateway] | None = None,
    ) -> None:
        self._gateway_for_user = gateway_for_user or (lambda user_id: gateway)
        self._repo = repo
        self._gateway = gateway
        self._drawings_dir = drawings_dir
        self._planner = PlannerAgent()
        self._sessions: dict[str, _ActiveMission] = {}
        self._session_lock = threading.Lock()

    def _evict_stale_sessions(
        self, user_id: str, *, max_per_user: int = 8, max_total: int = 256
    ) -> None:
        user_sids = [sid for sid, act in self._sessions.items() if act.user_id == user_id]
        while len(user_sids) >= max_per_user:
            self._sessions.pop(user_sids.pop(0), None)
        while len(self._sessions) >= max_total:
            self._sessions.pop(next(iter(self._sessions)), None)

    def clear_user_sessions(self, user_id: str, *, child_id: str | None = None) -> int:
        """Evict active sessions owned by ``user_id`` (optionally scoped to one child)."""
        with self._session_lock:
            to_remove = [
                sid
                for sid, act in self._sessions.items()
                if act.user_id == user_id and (child_id is None or act.session.child_id == child_id)
            ]
            for sid in to_remove:
                self._sessions.pop(sid, None)
            return len(to_remove)

    def _gate_for(self, user_id: str, child: ChildProfile) -> TimeGateState:
        stats = self._repo.get_session_stats(user_id, child.id)
        return evaluate_time_gate(
            elapsed_seconds=stats.elapsed_seconds,
            limit_seconds=0,
            bonus_seconds=stats.bonus_seconds,
        )

    def get_bootstrap(self, user_id: str) -> BootstrapDTO:
        children = self._repo.list_children(user_id)
        gates = {c.id: self._gate_for(user_id, c) for c in children}
        return BootstrapDTO(
            children=children,
            time_gates=gates,
            budget=self._gateway.get_budget_summary(),
        )

    def start_mission(
        self, child_id: str, track: TrainingTrack = "mixed", *, user_id: str
    ) -> MissionSession:
        child = self._repo.get_child(user_id, child_id)
        gate = self._gate_for(user_id, child)

        mastery = self._repo.list_mastery(user_id, child_id)
        new_math, new_eng = self._planner.compute_stage_upgrades(child, mastery)
        if (new_math, new_eng) != (child.math_stage, child.english_stage):
            child = self._repo.update_child_preferences(
                user_id, child_id, math_stage=new_math, english_stage=new_eng
            )

        session_id = f"sess-{uuid.uuid4().hex[:10]}"
        steps, practiced_words = build_steps_for_track(
            child=child,
            track=track,
            mastery=mastery,
            planner=self._planner,
            english_buddy=EnglishBuddyAgent(self._gateway_for_user(user_id)),
        )
        session = MissionSession(
            session_id=session_id,
            child_id=child.id,
            child_name=child.display_name,
            mode=child.mode,
            track=track,
            math_stage=child.math_stage,
            english_stage=child.english_stage,
            steps=steps,
            time_gate=gate,
        )
        with self._session_lock:
            self._evict_stale_sessions(user_id=user_id)
            self._sessions[session_id] = _ActiveMission(user_id, session, practiced_words)
        return session

    def submit_step(
        self,
        session_id: str,
        step_id: str,
        answer: str,
        attempt_number: int = 1,
        *,
        user_id: str,
    ) -> StepSubmissionResult:
        with self._session_lock:
            active = self._sessions.get(session_id)
        if active is None or active.user_id != user_id:
            raise KeyError("未找到学习会话")
        with active.lock:
            session = active.session
            step = next((s for s in session.steps if s.step_id == step_id), None)
            if step is None:
                raise KeyError("未找到学习步骤")
            attempts = active.attempts.setdefault(step_id, {})
            key = (attempt_number, answer.strip())
            result = attempts.get(key)
            if result is None:
                if step.completed:
                    result = next(reversed(attempts.values()))
                else:
                    result = self._grade_step(active, step, answer, len(attempts) + 1)
                    attempts[key] = result
            if result.session_completed and result.parent_report is None:
                practiced_math = [
                    s.math_problem.skill_id for s in session.steps if s.math_problem is not None
                ] + [
                    s.director_card.skill_id
                    for s in session.steps
                    if s.director_card is not None and s.director_card.domain == "math"
                ]
                report = ParentCopilotAgent(self._gateway_for_user(user_id)).generate_report(
                    child=self._repo.get_child(user_id, session.child_id),
                    practiced_skills=practiced_math,
                    struggled_skills=active.struggles,
                    english_words=active.words,
                )
                self._repo.save_report(user_id, report, complete_mission=True)
                result.parent_report = report
            return result

    def _grade_step(
        self, active: _ActiveMission, step: MissionStep, answer: str, attempt_number: int
    ) -> StepSubmissionResult:
        user_id = active.user_id
        session = active.session
        child = self._repo.get_child(user_id, session.child_id)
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
                if skill_id not in active.struggles:
                    active.struggles.append(skill_id)
                feedback_zh = MathCoachAgent(
                    self._gateway_for_user(user_id)
                ).generate_socratic_hint(prob, answer, attempt_number, child)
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
                correct = norm == target_word or bool(
                    re.search(rf"\b{re.escape(target_word)}\b", norm)
                )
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

        mastery = self._repo.record_attempt(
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

    def record_heartbeat(
        self, session_id: str, child_id: str, delta_seconds: int, *, user_id: str
    ) -> TimeGateState:
        with self._session_lock:
            active = self._sessions.get(session_id)
            if active is None or active.user_id != user_id or active.session.child_id != child_id:
                raise KeyError("未找到该孩子的学习会话")
        stats = self._repo.add_elapsed_seconds(user_id, child_id, delta_seconds)
        return evaluate_time_gate(
            elapsed_seconds=stats.elapsed_seconds,
            limit_seconds=0,
            bonus_seconds=stats.bonus_seconds,
        )

    def unlock_bonus_time(
        self, user_id: str, child_id: str, pin: str, bonus_seconds: int = 300
    ) -> tuple[bool, TimeGateState]:
        ok = self._repo.grant_bonus_seconds(user_id, child_id, pin=pin, bonus_seconds=bonus_seconds)
        return ok, self._gate_for(user_id, self._repo.get_child(user_id, child_id))

    def update_profile(
        self,
        user_id: str,
        child_id: str,
        *,
        display_name: str | None = None,
        age_years: float | None = None,
        avatar_emoji: str | None = None,
        mode: AgeInteractionMode | None = None,
        interests: list[str] | None = None,
        daily_limit_seconds: int | None = None,
        math_stage: str | None = None,
        english_stage: str | None = None,
    ) -> ChildProfile:
        return self._repo.update_child_preferences(
            user_id,
            child_id,
            display_name=display_name,
            age_years=age_years,
            avatar_emoji=avatar_emoji,
            mode=mode,
            interests=interests,
            daily_limit_seconds=daily_limit_seconds,
            math_stage=math_stage,
            english_stage=english_stage,
        )

    def create_magic_sticker(
        self,
        user_id: str,
        child_id: str,
        number_word: str = "two",
        color_word: str = "yellow",
        noun_word: str = "duck",
        prep_phrase: str = "",
        custom_idea: str = "",
        sketch_data_url: str = "",
    ) -> EarnedSticker:
        return mint_magic_sticker(
            self._repo,
            self._gateway_for_user(user_id),
            user_id=user_id,
            child_id=child_id,
            number_word=number_word,
            color_word=color_word,
            noun_word=noun_word,
            prep_phrase=prep_phrase,
            custom_idea=custom_idea,
            sketch_data_url=sketch_data_url,
            drawings_dir=self._drawings_dir,
        )

    def delete_child_sticker(
        self,
        child_id: str,
        sticker_id: str,
        *,
        user_id: str,
        allow_legacy_root: bool = False,
    ) -> None:
        existing = self._repo.delete_sticker(user_id, child_id, sticker_id)
        if existing is None:
            raise KeyError("未找到该贴纸")
        for url in (existing.image_url, existing.sketch_url):
            remove_owned_drawing_file(
                self._drawings_dir, url, user_id=user_id, allow_legacy_root=allow_legacy_root
            )

    def list_child_stickers(self, user_id: str, child_id: str) -> list[EarnedSticker]:
        return self._repo.list_stickers(user_id, child_id)

    def get_parent_dashboard(self, user_id: str) -> ParentDashboardDTO:
        children = self._repo.list_children(user_id)
        return ParentDashboardDTO(
            children=children,
            time_gates={c.id: self._gate_for(user_id, c) for c in children},
            mastery_by_child={c.id: self._repo.list_mastery(user_id, c.id) for c in children},
            reports={c.id: self._repo.get_latest_report(user_id, c.id) for c in children},
            stickers_by_child={c.id: self._repo.list_stickers(user_id, c.id) for c in children},
            budget=self._gateway.get_budget_summary(),
        )

    def get_printable_worksheet(self, user_id: str, child_id: str) -> PrintableWorksheetDTO:
        return create_printable_worksheet(self._repo, self._planner, user_id, child_id)

"""Facade orchestrating separated subject tracks, multi-agent feedback, and parent dashboard."""

from __future__ import annotations

import re
import uuid
from pathlib import Path

from early_learning.agents.tutor_agents import (
    EnglishBuddyAgent,
    MathCoachAgent,
    ParentCopilotAgent,
    PlannerAgent,
)
from early_learning.math_engine.generator import grade_math
from early_learning.orchestrator.models import (
    BootstrapDTO,
    MissionSession,
    ParentDashboardDTO,
    PrintableWorksheetDTO,
    StepSubmissionResult,
    TrainingTrack,
)
from early_learning.orchestrator.printable_and_stickers import (
    create_printable_worksheet,
    mint_magic_sticker,
    remove_owned_drawing_file,
)
from early_learning.orchestrator.track_builder import build_steps_for_track
from qinzi_hub.domain.models import (
    AgeInteractionMode,
    ChildProfile,
    EarnedSticker,
    LearningAttempt,
    TimeGateState,
)
from qinzi_hub.gateway.llm_gateway import LLMGateway
from qinzi_hub.repository.sqlite_repo import LearnerRepository
from qinzi_hub.safety.guardrails import evaluate_time_gate


class LearningSessionOrchestrator:
    """Narrow orchestration facade consumed by the FastAPI transport layer."""

    def __init__(
        self,
        repo: LearnerRepository,
        gateway: LLMGateway,
        drawings_dir: Path | None = None,
    ) -> None:
        self._repo = repo
        self._gateway = gateway
        self._drawings_dir = drawings_dir
        self._planner = PlannerAgent()
        self._math_coach = MathCoachAgent(gateway)
        self._english_buddy = EnglishBuddyAgent(gateway)
        self._parent_copilot = ParentCopilotAgent(gateway)
        self._sessions: dict[str, MissionSession] = {}
        self._session_struggles: dict[str, list[str]] = {}
        self._session_words: dict[str, list[str]] = {}

    def _evict_stale_sessions(self, max_sessions: int = 64) -> None:
        while len(self._sessions) >= max_sessions:
            oldest_id = next(iter(self._sessions))
            self._sessions.pop(oldest_id, None)
            self._session_struggles.pop(oldest_id, None)
            self._session_words.pop(oldest_id, None)

    def _gate_for(self, child: ChildProfile) -> TimeGateState:
        stats = self._repo.get_session_stats(child.id)
        return evaluate_time_gate(
            elapsed_seconds=stats.elapsed_seconds,
            limit_seconds=0,
            bonus_seconds=stats.bonus_seconds,
        )

    def get_bootstrap(self) -> BootstrapDTO:
        children = self._repo.list_children()
        gates = {c.id: self._gate_for(c) for c in children}
        return BootstrapDTO(
            children=children,
            time_gates=gates,
            budget=self._gateway.get_budget_summary(),
        )

    def start_mission(self, child_id: str, track: TrainingTrack = "mixed") -> MissionSession:
        child = self._repo.get_child(child_id)
        gate = self._gate_for(child)

        mastery = self._repo.list_mastery(child_id)
        new_math, new_eng = self._planner.compute_stage_upgrades(child, mastery)
        if (new_math, new_eng) != (child.math_stage, child.english_stage):
            child = self._repo.update_child_preferences(
                child_id, math_stage=new_math, english_stage=new_eng
            )

        session_id = f"sess-{uuid.uuid4().hex[:10]}"
        steps, practiced_words = build_steps_for_track(
            child=child,
            track=track,
            mastery=mastery,
            planner=self._planner,
            english_buddy=self._english_buddy,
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
        self._evict_stale_sessions()
        self._sessions[session_id] = session
        self._session_struggles[session_id] = []
        self._session_words[session_id] = practiced_words
        return session

    def submit_step(
        self, session_id: str, step_id: str, answer: str, attempt_number: int = 1
    ) -> StepSubmissionResult:
        session = self._sessions.get(session_id)
        if session is None:
            raise KeyError(f"Unknown session_id: {session_id}")
        child = self._repo.get_child(session.child_id)
        step = next((s for s in session.steps if s.step_id == step_id), None)
        if step is None:
            raise KeyError(f"Unknown step_id: {step_id}")

        correct = False
        feedback_zh = ""
        replay_en = ""
        domain = "math"
        skill_id = "count_1_5"

        if step.kind == "math" and step.math_problem is not None:
            prob = step.math_problem
            domain, skill_id = "math", prob.skill_id
            outcome = grade_math(prob, answer)
            correct = outcome.correct
            if correct:
                feedback_zh = f"太棒啦！{outcome.default_hint_zh}"
            else:
                if skill_id not in self._session_struggles[session_id]:
                    self._session_struggles[session_id].append(skill_id)
                feedback_zh = self._math_coach.generate_socratic_hint(
                    prob, answer, attempt_number, child
                )
        elif step.kind == "buggy_robot" and step.buggy_robot is not None:
            buggy = step.buggy_robot
            domain, skill_id = "ai_literacy", "buggy_robot_audit"
            correct = str(answer).strip() == str(buggy.buggy_step_index)
            feedback_zh = (
                buggy.explain_fix_zh
                if correct
                else "再仔细看看每一步的算式哦！波波在哪一步算错啦？"
            )
        elif step.kind == "english" and step.english_activity is not None:
            act = step.english_activity
            domain, skill_id = "english", act.answer_word_id
            if act.kind in ("micro_story", "magic_canvas"):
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
                feedback_zh = (
                    f"Bingo! Awesome {act.answer_word_id}!"
                    if correct
                    else "再点一下喇叭听听发音，找找对应的图画朋友吧！"
                )
        elif step.kind == "director_card" and step.director_card is not None:
            card = step.director_card
            domain, skill_id = card.domain, card.skill_id
            correct = answer.strip().lower() != "retry"
            feedback_zh = (
                "已记录弟弟完成实景互动！快给弟弟一个大大的拥抱吧 🤗"
                if correct
                else "没关系，3.5岁重在开心体验，明天换个玩具再玩一次！"
            )

        mastery = self._repo.record_attempt(
            LearningAttempt(
                child_id=child.id,
                domain=domain,  # type: ignore[arg-type]
                skill_id=skill_id,
                correct=correct,
                attempt_number=attempt_number,
            )
        )
        if correct or attempt_number >= 3 or step.kind == "director_card":
            step.completed = True

        all_done = all(s.completed for s in session.steps)
        report = None
        if all_done:
            self._repo.increment_completed_missions(child.id)
            practiced_math = [
                s.math_problem.skill_id for s in session.steps if s.math_problem is not None
            ]
            report = self._parent_copilot.generate_report(
                child=child,
                practiced_skills=practiced_math,
                struggled_skills=self._session_struggles.get(session_id, []),
                english_words=self._session_words.get(session_id, []),
            )
            self._repo.save_report(report)

        return StepSubmissionResult(
            correct=correct,
            step_completed=step.completed,
            session_completed=all_done,
            coach_feedback_zh=feedback_zh,
            spoken_english_replay=replay_en,
            updated_mastery=mastery,
            parent_report=report,
        )

    def record_heartbeat(self, child_id: str, delta_seconds: int) -> TimeGateState:
        _ = self._repo.get_child(child_id)
        stats = self._repo.add_elapsed_seconds(child_id, delta_seconds)
        return evaluate_time_gate(
            elapsed_seconds=stats.elapsed_seconds,
            limit_seconds=0,
            bonus_seconds=stats.bonus_seconds,
        )

    def unlock_bonus_time(
        self, child_id: str, pin: str, bonus_seconds: int = 300
    ) -> tuple[bool, TimeGateState]:
        ok = self._repo.grant_bonus_seconds(child_id, pin=pin, bonus_seconds=bonus_seconds)
        return ok, self._gate_for(self._repo.get_child(child_id))

    def update_profile(
        self,
        child_id: str,
        *,
        display_name: str | None = None,
        mode: AgeInteractionMode | None = None,
        interests: list[str] | None = None,
        daily_limit_seconds: int | None = None,
        math_stage: str | None = None,
        english_stage: str | None = None,
    ) -> ChildProfile:
        return self._repo.update_child_preferences(
            child_id,
            display_name=display_name,
            mode=mode,
            interests=interests,
            daily_limit_seconds=daily_limit_seconds,
            math_stage=math_stage,
            english_stage=english_stage,
        )

    def create_magic_sticker(
        self,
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
            self._gateway,
            child_id=child_id,
            number_word=number_word,
            color_word=color_word,
            noun_word=noun_word,
            prep_phrase=prep_phrase,
            custom_idea=custom_idea,
            sketch_data_url=sketch_data_url,
            drawings_dir=self._drawings_dir,
        )

    def delete_child_sticker(self, child_id: str, sticker_id: str) -> None:
        existing = next(
            (s for s in self._repo.list_stickers(child_id) if s.id == sticker_id), None
        )
        self._repo.delete_sticker(child_id, sticker_id)
        if existing is not None:
            remove_owned_drawing_file(self._drawings_dir, existing.image_url)
            remove_owned_drawing_file(self._drawings_dir, existing.sketch_url)

    def list_child_stickers(self, child_id: str) -> list[EarnedSticker]:
        return self._repo.list_stickers(child_id)

    def get_parent_dashboard(self) -> ParentDashboardDTO:
        children = self._repo.list_children()
        return ParentDashboardDTO(
            children=children,
            time_gates={c.id: self._gate_for(c) for c in children},
            mastery_by_child={c.id: self._repo.list_mastery(c.id) for c in children},
            reports={c.id: self._repo.get_latest_report(c.id) for c in children},
            stickers_by_child={c.id: self._repo.list_stickers(c.id) for c in children},
            budget=self._gateway.get_budget_summary(),
        )

    def get_printable_worksheet(self, child_id: str) -> PrintableWorksheetDTO:
        return create_printable_worksheet(self._repo, self._planner, child_id)

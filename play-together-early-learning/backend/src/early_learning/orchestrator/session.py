"""Facade orchestrating separated subject tracks, multi-agent feedback, and parent dashboard."""

from __future__ import annotations

import threading
import uuid
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path

from early_learning.agents.tutor_agents import (
    EnglishBuddyAgent,
    ParentCopilotAgent,
    PlannerAgent,
)
from early_learning.artwork import remove_owned_drawing_file
from early_learning.orchestrator.insights import build_child_review_queue
from early_learning.orchestrator.models import (
    BootstrapDTO,
    MissionSession,
    ParentDashboardDTO,
    PrintableSubject,
    PrintableWorksheetDTO,
    StepSubmissionResult,
    TimeGateLockedError,
    TrainingTrack,
)
from early_learning.orchestrator.printable_and_stickers import (
    create_printable_worksheet,
    mint_magic_sticker,
)
from early_learning.orchestrator.step_grading import grade_step
from early_learning.orchestrator.track_builder import build_steps_for_track
from qinzi_hub.domain.models import (
    AgeInteractionMode,
    ChildProfile,
    EarnedSticker,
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
            limit_seconds=child.daily_limit_seconds,
            bonus_seconds=stats.bonus_seconds,
        )

    def get_bootstrap(self, user_id: str) -> BootstrapDTO:
        children = self._repo.list_children(user_id)
        gates = {c.id: self._gate_for(user_id, c) for c in children}
        queues = {
            c.id: build_child_review_queue(c.id, self._repo.list_mastery(user_id, c.id))
            for c in children
        }
        return BootstrapDTO(
            children=children,
            time_gates=gates,
            review_queues=queues,
            budget=self._gateway.get_budget_summary(),
        )

    def start_mission(
        self, child_id: str, track: TrainingTrack = "mixed", *, user_id: str
    ) -> MissionSession:
        child = self._repo.get_child(user_id, child_id)
        gate = self._gate_for(user_id, child)
        if gate.locked:
            raise TimeGateLockedError(gate)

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
                    result = grade_step(
                        self._repo,
                        self._gateway_for_user(user_id),
                        user_id,
                        session,
                        active.struggles,
                        step,
                        answer,
                        len(attempts) + 1,
                    )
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

    def record_heartbeat(
        self, session_id: str, child_id: str, delta_seconds: int, *, user_id: str
    ) -> TimeGateState:
        with self._session_lock:
            active = self._sessions.get(session_id)
            if active is None or active.user_id != user_id or active.session.child_id != child_id:
                raise KeyError("未找到该孩子的学习会话")
        child = self._repo.get_child(user_id, child_id)
        stats = self._repo.add_elapsed_seconds(user_id, child_id, delta_seconds)
        return evaluate_time_gate(
            elapsed_seconds=stats.elapsed_seconds,
            limit_seconds=child.daily_limit_seconds,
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
        mastery_by_child = {c.id: self._repo.list_mastery(user_id, c.id) for c in children}
        return ParentDashboardDTO(
            children=children,
            time_gates={c.id: self._gate_for(user_id, c) for c in children},
            mastery_by_child=mastery_by_child,
            review_queues={
                c.id: build_child_review_queue(c.id, mastery_by_child[c.id]) for c in children
            },
            reports={c.id: self._repo.get_latest_report(user_id, c.id) for c in children},
            stickers_by_child={c.id: self._repo.list_stickers(user_id, c.id) for c in children},
            budget=self._gateway.get_budget_summary(),
        )

    def get_printable_worksheet(
        self,
        user_id: str,
        child_id: str,
        *,
        seed: int | None = None,
        subject: PrintableSubject = "both",
    ) -> PrintableWorksheetDTO:
        return create_printable_worksheet(
            self._repo, self._planner, user_id, child_id, seed=seed, subject=subject
        )

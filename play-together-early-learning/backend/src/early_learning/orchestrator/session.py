"""Facade orchestrating separated subject tracks, multi-agent feedback, and parent dashboard."""

from __future__ import annotations

import uuid
from collections.abc import Callable
from pathlib import Path

from early_learning.agents.tutor_agents import EnglishBuddyAgent, PlannerAgent
from early_learning.artwork import remove_owned_drawing_file
from early_learning.english_engine.director_cards import DirectorCard
from early_learning.orchestrator.dashboard_builder import (
    attach_completed_mission_report,
    build_bootstrap_dto,
    build_parent_dashboard_dto,
)
from early_learning.orchestrator.director_swap import swap_director_card_in_active_mission
from early_learning.orchestrator.mission_persistence import (
    ActiveMissionCache,
    award_mission_stars,
    persist_mission_snapshot,
    try_restore_active_mission,
)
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
from qinzi_hub.repository.progress_store import ProgressRepository
from qinzi_hub.repository.sqlite_repo import LearnerRepository
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.safety.guardrails import evaluate_time_gate


class LearningSessionOrchestrator:
    """Narrow orchestration facade consumed by the FastAPI transport layer."""

    def __init__(
        self,
        repo: LearnerRepository,
        gateway: LLMGateway,
        drawings_dir: Path | None = None,
        gateway_for_user: Callable[[str], LLMGateway] | None = None,
        stars_store: StarsRepository | None = None,
        progress_store: ProgressRepository | None = None,
    ) -> None:
        self._gateway_for_user = gateway_for_user or (lambda user_id: gateway)
        self._repo = repo
        self._gateway = gateway
        self._drawings_dir = drawings_dir
        self._stars = stars_store
        self._progress = progress_store
        self._planner = PlannerAgent()
        self._cache = ActiveMissionCache(progress_store)
        self._sessions = self._cache._sessions

    def clear_user_sessions(self, user_id: str, *, child_id: str | None = None) -> int:
        """Evict active sessions owned by ``user_id`` (optionally scoped to one child)."""
        return self._cache.clear(user_id, child_id=child_id)

    def _gate_for(self, user_id: str, child: ChildProfile) -> TimeGateState:
        stats = self._repo.get_session_stats(user_id, child.id)
        return evaluate_time_gate(
            elapsed_seconds=stats.elapsed_seconds,
            limit_seconds=child.daily_limit_seconds,
            bonus_seconds=stats.bonus_seconds,
        )

    def get_bootstrap(self, user_id: str) -> BootstrapDTO:
        return build_bootstrap_dto(
            repo=self._repo,
            gateway=self._gateway,
            stars_store=self._stars,
            progress_store=self._progress,
            gate_for=self._gate_for,
            user_id=user_id,
        )

    def start_mission(
        self, child_id: str, track: TrainingTrack = "mixed", *, user_id: str, resume: bool = True, scene: str = "all"
    ) -> MissionSession:
        child = self._repo.get_child(user_id, child_id)
        gate = self._gate_for(user_id, child)
        if gate.locked:
            raise TimeGateLockedError(gate)

        if resume:
            restored = try_restore_active_mission(
                self._progress, user_id=user_id, child=child, track=track, gate=gate
            )
            if restored is not None:
                sess, words, struggles = restored
                self._cache.put(user_id, sess, words, struggles)
                return sess
        elif self._progress is not None:
            self._progress.clear_active_missions(user_id, child_id, track=track)

        mastery = self._repo.list_mastery(user_id, child_id)
        new_math, new_eng = self._planner.compute_stage_upgrades(child, mastery)
        if (new_math, new_eng) != (child.math_stage, child.english_stage):
            child = self._repo.update_child_preferences(
                user_id, child_id, math_stage=new_math, english_stage=new_eng
            )

        session_id = f"sess-{uuid.uuid4().hex[:10]}"
        steps, practiced_words = build_steps_for_track(
            child=child, track=track, mastery=mastery, planner=self._planner,
            english_buddy=EnglishBuddyAgent(self._gateway_for_user(user_id)), scene=scene,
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
        self._cache.put(user_id, session, practiced_words)
        persist_mission_snapshot(
            self._progress, user_id=user_id, session=session, words=practiced_words, struggles=[]
        )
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
        active = self._cache.get_or_restore(user_id, session_id)
        if active is None:
            raise KeyError("未找到学习会话")
        with active.lock:
            session = active.session
            step = next((s for s in session.steps if s.step_id == step_id), None)
            if step is None:
                raise KeyError("未找到学习步骤")
            attempts = active.attempts.setdefault(step_id, {})
            key = (attempt_number, answer.strip())
            if step.completed and not attempts:
                # A restored step has already been persisted, including its side effects.
                return StepSubmissionResult(
                    correct=step.outcome == "correct",
                    step_completed=True,
                    session_completed=all(s.completed for s in session.steps),
                    coach_feedback_zh="这张已跳过。" if step.outcome == "skipped" else "这一关已记录。",
                )
            result = next(reversed(attempts.values())) if step.completed else attempts.get(key)
            if result is not None and not result.session_completed and all(
                s.completed for s in session.steps
            ):
                # A delayed retry of an earlier step must not reopen a finished group.
                return result.model_copy(update={"session_completed": True, "stars_earned": 0})
            if result is None:
                result = grade_step(
                    self._repo,
                    self._gateway_for_user(user_id),
                    user_id,
                    session,
                    active.struggles,
                    step,
                    answer,
                    step.attempt_count + 1,
                )
                attempts[key] = result
            attach_completed_mission_report(
                repo=self._repo,
                gateway=self._gateway_for_user(user_id),
                user_id=user_id,
                session=session,
                struggles=active.struggles,
                words=active.words,
                result=result,
            )
            result.stars_earned = award_mission_stars(
                self._stars, user_id=user_id, session=session, step=step, result=result
            )
            persist_mission_snapshot(
                self._progress,
                user_id=user_id,
                session=session,
                words=active.words,
                struggles=active.struggles,
                completed=result.session_completed,
            )
            return result

    def swap_director_card(
        self, *, user_id: str, session_id: str, step_id: str, scene: str = "all", exclude_titles: list[str] | None = None
    ) -> DirectorCard:
        active = self._cache.get_or_restore(user_id, session_id)
        if active is None:
            raise KeyError("未找到学习会话")
        return swap_director_card_in_active_mission(
            repo=self._repo, progress_store=self._progress, active=active,
            user_id=user_id, step_id=step_id, scene=scene, exclude_titles=exclude_titles,
        )

    def record_heartbeat(
        self, session_id: str, child_id: str, delta_seconds: int, *, user_id: str
    ) -> TimeGateState:
        active = self._cache.get_or_restore(user_id, session_id)
        if active is None or active.session.child_id != child_id:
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
        self, user_id: str, child_id: str, *, display_name: str | None = None,
        age_years: float | None = None, avatar_emoji: str | None = None,
        mode: AgeInteractionMode | None = None, interests: list[str] | None = None,
        daily_limit_seconds: int | None = None, math_stage: str | None = None,
        english_stage: str | None = None, birth_date: str | None = None,
        gender: str | None = None, hidden_studios: list[str] | None = None,
        bedtime_hour: int | None = None,
    ) -> ChildProfile:
        return self._repo.update_child_preferences(
            user_id, child_id, display_name=display_name, age_years=age_years,
            avatar_emoji=avatar_emoji, mode=mode, interests=interests,
            daily_limit_seconds=daily_limit_seconds, math_stage=math_stage,
            english_stage=english_stage, birth_date=birth_date, gender=gender,
            hidden_studios=hidden_studios, bedtime_hour=bedtime_hour,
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
        style: str = "watercolor",
    ) -> EarnedSticker:
        sticker = mint_magic_sticker(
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
            style=style,
            drawings_dir=self._drawings_dir,
        )
        if self._stars is not None:
            self._stars.award_stars(
                user_id,
                child_id,
                delta=2,
                source="drawing_create",
                source_key=f"drawing:{sticker.id}",
                reason_zh="完成一幅魔法绘本画",
            )
        return sticker

    def delete_child_sticker(
        self,
        child_id: str,
        sticker_id: str,
        *,
        user_id: str,
        allow_legacy_root: bool = False,
    ) -> EarnedSticker:
        existing = self._repo.delete_sticker(user_id, child_id, sticker_id)
        if existing is None:
            raise KeyError("未找到该贴纸")
        for url in (existing.image_url, existing.sketch_url):
            remove_owned_drawing_file(
                self._drawings_dir, url, user_id=user_id, allow_legacy_root=allow_legacy_root
            )
        return existing

    def list_child_stickers(self, user_id: str, child_id: str) -> list[EarnedSticker]:
        return self._repo.list_stickers(user_id, child_id)

    def get_parent_dashboard(self, user_id: str) -> ParentDashboardDTO:
        return build_parent_dashboard_dto(
            repo=self._repo,
            gateway=self._gateway,
            stars_store=self._stars,
            gate_for=self._gate_for,
            user_id=user_id,
        )

    def get_printable_worksheet(
        self,
        user_id: str,
        child_id: str,
        *,
        seed: int | None = None,
        subject: PrintableSubject = "both",
        difficulty: int = 1,
        weak_only: bool = False,
    ) -> PrintableWorksheetDTO:
        return create_printable_worksheet(
            self._repo, self._planner, user_id, child_id,
            seed=seed, subject=subject, difficulty=difficulty, weak_only=weak_only,
        )

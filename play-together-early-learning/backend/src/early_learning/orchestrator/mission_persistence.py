"""Helpers for persisting active missions across restarts and awarding mission stars."""

from __future__ import annotations

import threading
from dataclasses import dataclass, field

from early_learning.orchestrator.models import (
    MissionSession,
    MissionStep,
    StepSubmissionResult,
    TrainingTrack,
)
from pydantic import BaseModel, Field, ValidationError
from qinzi_hub.domain.models import ChildProfile, TimeGateState
from qinzi_hub.repository.progress_store import ProgressRepository
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.time_utils import app_today


class PersistedMissionPayload(BaseModel):
    """Serializable active mission checkpoint stored in SQLite."""

    session: MissionSession
    words: list[str] = Field(default_factory=list)
    struggles: list[str] = Field(default_factory=list)


def compute_current_step_idx(steps: list[MissionStep]) -> int:
    """Return the index of the first incomplete step (or len(steps) if finished)."""
    for idx, step in enumerate(steps):
        if not step.completed:
            return idx
    return len(steps)


def persist_mission_snapshot(
    progress_store: ProgressRepository | None,
    *,
    user_id: str,
    session: MissionSession,
    words: list[str],
    struggles: list[str],
    completed: bool = False,
) -> None:
    """Write active mission checkpoint and update the studio Continue Learning pointer."""
    if progress_store is None:
        return
    step_idx = compute_current_step_idx(session.steps)
    session.current_step_idx = step_idx
    payload = PersistedMissionPayload(session=session, words=list(words), struggles=list(struggles))
    progress_store.save_active_mission(
        user_id,
        session.child_id,
        session_id=session.session_id,
        track=session.track,
        session_date=app_today().isoformat(),
        payload_json=payload.model_dump_json(),
        current_step_idx=step_idx,
        completed=completed,
    )
    if session.track in ("math", "english"):
        total = max(1, len(session.steps))
        is_director = session.mode == "director"
        title_zh = (
            ("客厅数学卡" if is_director else "数学闯关屋")
            if session.track == "math"
            else ("律动英语卡" if is_director else "英语听音玩")
        )
        subtitle_zh = (
            f"已完成一组（{total}/{total}）· 点进再来一组"
            if completed
            else f"进行中 · 第 {min(step_idx + 1, total)}/{total} 关"
        )
        skipped = sum(s.outcome == "skipped" for s in session.steps)
        if skipped:
            played = sum(s.completed and s.outcome != "skipped" for s in session.steps)
            subtitle_zh = f"已玩 {played}/{total} 张 · 跳过 {skipped} 张"
        guided = sum(s.outcome == "guided" for s in session.steps)
        if guided:
            subtitle_zh = f"已练习 {step_idx}/{total} 题 · 示范 {guided} 题"
        progress_store.upsert_resume_state(
            user_id,
            session.child_id,
            studio=session.track,
            title_zh=title_zh,
            subtitle_zh=subtitle_zh,
            cursor={
                "session_id": session.session_id,
                "step_idx": step_idx,
                "total_steps": total,
                "completed": completed,
            },
        )


def try_restore_active_mission(
    progress_store: ProgressRepository | None,
    *,
    user_id: str,
    child: ChildProfile,
    track: TrainingTrack,
    gate: TimeGateState,
) -> tuple[MissionSession, list[str], list[str]] | None:
    """Restore today's latest unfinished mission for this child & track if compatible."""
    if progress_store is None:
        return None
    loaded = progress_store.load_active_mission(
        user_id, child.id, track=track, session_date=app_today().isoformat()
    )
    if loaded is None:
        return None
    _, payload_json, _ = loaded
    try:
        payload = PersistedMissionPayload.model_validate_json(payload_json)
    except ValidationError:
        return None
    session = payload.session
    if session.mode != child.mode or all(s.completed for s in session.steps):
        return None
    if track in ("math", "mixed") and session.math_stage != child.math_stage:
        return None
    if track in ("english", "mixed", "storybook") and session.english_stage != child.english_stage:
        return None
    session.time_gate = gate
    session.current_step_idx = compute_current_step_idx(session.steps)
    session.resumed = True
    return session, list(payload.words), list(payload.struggles)


def try_restore_mission_by_id(
    progress_store: ProgressRepository | None,
    *,
    user_id: str,
    session_id: str,
) -> tuple[MissionSession, list[str], list[str]] | None:
    """Recover a persisted mission by session_id (e.g. after container restart)."""
    if progress_store is None:
        return None
    loaded = progress_store.load_mission_by_id(user_id, session_id)
    if loaded is None:
        return None
    _, payload_json, _, completed = loaded
    try:
        payload = PersistedMissionPayload.model_validate_json(payload_json)
    except ValidationError:
        return None
    # Rows marked completed by clear_active_missions may still have unfinished steps; never revive them.
    if completed and not all(s.completed for s in payload.session.steps):
        return None
    payload.session.current_step_idx = compute_current_step_idx(payload.session.steps)
    return payload.session, list(payload.words), list(payload.struggles)


def award_mission_stars(
    stars_store: StarsRepository | None,
    *,
    user_id: str,
    session: MissionSession,
    step: MissionStep,
    result: StepSubmissionResult,
) -> int:
    """Atomically award idempotent stars for mission step and full-mission completion."""
    if stars_store is None:
        return 0
    total_earned = 0
    track_label = "数学" if session.track == "math" else "英语" if session.track == "english" else "启蒙"
    if result.correct and result.step_completed:
        step_res = stars_store.award_stars(
            user_id,
            session.child_id,
            delta=1,
            source="mission_step",
            source_key=f"mission:{session.session_id}:step:{step.step_id}",
            reason_zh=f"完成{track_label}闯关第 {step.index + 1} 关",
        )
        total_earned += step_res.delta_applied
    if result.session_completed and not any(s.outcome == "skipped" for s in session.steps):
        done_res = stars_store.award_stars(
            user_id,
            session.child_id,
            delta=2,
            source="mission_complete",
            source_key=f"mission:{session.session_id}:complete",
            reason_zh=f"参与整组{track_label}活动奖励",
        )
        total_earned += done_res.delta_applied
    return total_earned


@dataclass
class ActiveMissionRecord:
    """In-memory active mission entry with per-session grading lock."""

    user_id: str
    session: MissionSession
    words: list[str]
    struggles: list[str] = field(default_factory=list)
    attempts: dict[str, dict[tuple[int, str], StepSubmissionResult]] = field(default_factory=dict)
    lock: threading.Lock = field(default_factory=threading.Lock)


class ActiveMissionCache:
    """Thread-safe bounded cache backed by ProgressRepository for restart resilience."""

    def __init__(self, progress_store: ProgressRepository | None = None) -> None:
        self._progress = progress_store
        self._sessions: dict[str, ActiveMissionRecord] = {}
        self._lock = threading.Lock()

    def _evict(self, user_id: str, *, max_per_user: int = 8, max_total: int = 256) -> None:
        user_sids = [sid for sid, act in self._sessions.items() if act.user_id == user_id]
        while len(user_sids) >= max_per_user:
            self._sessions.pop(user_sids.pop(0), None)
        while len(self._sessions) >= max_total:
            self._sessions.pop(next(iter(self._sessions)), None)

    def put(
        self,
        user_id: str,
        session: MissionSession,
        words: list[str],
        struggles: list[str] | None = None,
    ) -> ActiveMissionRecord:
        with self._lock:
            existing = self._sessions.get(session.session_id)
            if existing is not None and existing.user_id == user_id:
                existing.session = session
                return existing
            self._evict(user_id=user_id)
            record = ActiveMissionRecord(user_id, session, words, list(struggles or []))
            self._sessions[session.session_id] = record
            return record

    def get_or_restore(self, user_id: str, session_id: str) -> ActiveMissionRecord | None:
        with self._lock:
            active = self._sessions.get(session_id)
            if active is not None:
                return active if active.user_id == user_id else None
        restored = try_restore_mission_by_id(self._progress, user_id=user_id, session_id=session_id)
        if restored is None:
            return None
        sess, words, struggles = restored
        return self.put(user_id, sess, words, struggles)

    def clear(self, user_id: str, *, child_id: str | None = None) -> int:
        with self._lock:
            to_remove = [
                sid
                for sid, act in self._sessions.items()
                if act.user_id == user_id and (child_id is None or act.session.child_id == child_id)
            ]
            for sid in to_remove:
                self._sessions.pop(sid, None)
        if self._progress is not None and child_id is not None:
            self._progress.clear_active_missions(user_id, child_id)
        return len(to_remove)


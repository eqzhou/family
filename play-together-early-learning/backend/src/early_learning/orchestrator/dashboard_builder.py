"""DTO assembly helpers for bootstrap, parent dashboard, and completed-mission reports."""

from __future__ import annotations

from collections.abc import Callable

from early_learning.agents.tutor_agents import ParentCopilotAgent
from early_learning.orchestrator.insights import build_child_review_queue
from early_learning.orchestrator.models import (
    BootstrapDTO,
    MissionSession,
    ParentDashboardDTO,
    StepSubmissionResult,
)
from qinzi_hub.domain.models import ChildProfile, TimeGateState
from qinzi_hub.gateway.llm_gateway import LLMGateway
from qinzi_hub.repository.progress_store import ProgressRepository
from qinzi_hub.repository.sqlite_repo import LearnerRepository
from qinzi_hub.repository.stars_store import StarsRepository


def build_bootstrap_dto(
    *,
    repo: LearnerRepository,
    gateway: LLMGateway,
    stars_store: StarsRepository | None,
    progress_store: ProgressRepository | None,
    gate_for: Callable[[str, ChildProfile], TimeGateState],
    user_id: str,
) -> BootstrapDTO:
    """Assemble single-RTT bootstrap snapshot with review queues, stars, and resume pointers."""
    children = repo.list_children(user_id)
    child_ids = [c.id for c in children]
    return BootstrapDTO(
        children=children,
        time_gates={c.id: gate_for(user_id, c) for c in children},
        review_queues={
            c.id: build_child_review_queue(c.id, repo.list_mastery(user_id, c.id))
            for c in children
        },
        star_summaries=(
            stars_store.get_summaries_for_children(user_id, child_ids)
            if stars_store is not None
            else {}
        ),
        resume_states=(
            progress_store.get_latest_resume_map(user_id, child_ids)
            if progress_store is not None
            else {}
        ),
        budget=gateway.get_budget_summary(),
    )


def build_parent_dashboard_dto(
    *,
    repo: LearnerRepository,
    gateway: LLMGateway,
    stars_store: StarsRepository | None,
    gate_for: Callable[[str, ChildProfile], TimeGateState],
    user_id: str,
) -> ParentDashboardDTO:
    """Assemble Parent Console dashboard with mastery, stars, wishes, and reports."""
    children = repo.list_children(user_id)
    child_ids = [c.id for c in children]
    mastery_by_child = {c.id: repo.list_mastery(user_id, c.id) for c in children}
    return ParentDashboardDTO(
        children=children,
        time_gates={c.id: gate_for(user_id, c) for c in children},
        mastery_by_child=mastery_by_child,
        review_queues={
            c.id: build_child_review_queue(c.id, mastery_by_child[c.id]) for c in children
        },
        star_summaries=(
            stars_store.get_summaries_for_children(user_id, child_ids, recent_limit=10)
            if stars_store is not None
            else {}
        ),
        wishes_by_child=(
            {cid: stars_store.list_wishes(user_id, cid) for cid in child_ids}
            if stars_store is not None
            else {}
        ),
        reports={c.id: repo.get_latest_report(user_id, c.id) for c in children},
        stickers_by_child={c.id: repo.list_stickers(user_id, c.id) for c in children},
        budget=gateway.get_budget_summary(),
    )


def attach_completed_mission_report(
    *,
    repo: LearnerRepository,
    gateway: LLMGateway,
    user_id: str,
    session: MissionSession,
    struggles: list[str],
    words: list[str],
    result: StepSubmissionResult,
) -> None:
    """Generate and persist the parent report once all steps in a mission are completed."""
    if not result.session_completed or result.parent_report is not None:
        return
    played = [s for s in session.steps if s.outcome != "skipped"]
    if not played:
        return
    if any(s.director_card for s in played):
        words = [
            s.director_card.skill_id
            for s in played
            if s.director_card and s.director_card.domain == "english"
        ]
    practiced_math = [
        s.math_problem.skill_id for s in session.steps if s.math_problem is not None
    ] + [
        s.director_card.skill_id
        for s in played
        if s.director_card is not None and s.director_card.domain == "math"
    ]
    report = ParentCopilotAgent(gateway).generate_report(
        child=repo.get_child(user_id, session.child_id),
        practiced_skills=practiced_math,
        struggled_skills=struggles,
        english_words=words,
    )
    full_group = len(played) == len(session.steps)
    guided = sum(s.outcome == "guided" for s in played)
    if guided:
        report.summary_headline = f"本组练习了 {len(played)} 题，其中 {guided} 题提供了示范。"
        report.focus_points = ["下次可以挑一道示范题，和孩子一起慢慢试。", *report.focus_points[:2]]
    elif not full_group:
        report.summary_headline = f"本组陪玩了 {len(played)}/{len(session.steps)} 张卡。"
    report = report.model_copy(
        update={
            "practiced_skills": list(dict.fromkeys(practiced_math)),
            "struggled_skills": list(dict.fromkeys(struggles)),
            "english_words": list(dict.fromkeys(words)),
            "track_summaries": [report.summary_headline] if report.summary_headline else [],
        }
    )
    repo.save_report(user_id, report, complete_mission=full_group)
    latest = repo.get_latest_report(user_id, session.child_id)
    result.parent_report = (
        latest if latest is not None and latest.report_date == report.report_date else report
    )

"""Single-card swap helper for living-room Director sessions (zero bonus penalty)."""

from __future__ import annotations

from early_learning.curriculum.catalog import VOCAB_BY_ID
from early_learning.english_engine.director_cards import DirectorCard
from early_learning.english_engine.director_english_deck import swap_one_living_room_english_card
from early_learning.english_engine.director_math_deck import swap_one_living_room_math_card
from early_learning.orchestrator.mission_persistence import (
    ActiveMissionRecord,
    persist_mission_snapshot,
)
from qinzi_hub.domain.spaced_repetition import prioritized_english_review_ids
from qinzi_hub.repository.progress_store import ProgressRepository
from qinzi_hub.repository.sqlite_repo import LearnerRepository


def swap_director_card_in_active_mission(
    *,
    repo: LearnerRepository,
    progress_store: ProgressRepository | None,
    active: ActiveMissionRecord,
    user_id: str,
    step_id: str,
    scene: str = "all",
    exclude_titles: list[str] | None = None,
) -> DirectorCard:
    """Replace an uncompleted Director card in-place without marking it skipped."""
    with active.lock:
        session = active.session
        step = next((s for s in session.steps if s.step_id == step_id), None)
        if step is None or step.kind != "director_card" or step.director_card is None:
            raise KeyError("未找到可更换的互动卡")
        if step.completed:
            raise ValueError("已完成的互动卡无法更换")
        child = repo.get_child(user_id, session.child_id)
        current_titles = [
            s.director_card.title_zh
            for s in session.steps
            if s.director_card is not None
        ]
        all_excluded = [*current_titles, *(exclude_titles or ())]
        if step.director_card.domain == "english":
            mastery = repo.list_mastery(user_id, session.child_id, domain="english")
            known_words = {m.skill_id for m in mastery if m.level >= 1}
            due_words = prioritized_english_review_ids(mastery, allowed_vocab_ids=VOCAB_BY_ID)
            replacement = swap_one_living_room_english_card(
                known_word_ids=known_words,
                due_word_ids=due_words,
                english_stage=child.english_stage,
                interests=child.interests,
                scene=scene,
                current_title=step.director_card.title_zh,
                visible_titles=current_titles,
                exclude_titles=exclude_titles,
            )
        else:
            replacement = swap_one_living_room_math_card(
                slot_index=step.index,
                interests=child.interests,
                math_stage=child.math_stage,
                scene=scene,
                current_title=step.director_card.title_zh,
                visible_titles=current_titles,
                exclude_titles=all_excluded,
            )
        step.director_card = replacement
        step.outcome = None
        persist_mission_snapshot(
            progress_store,
            user_id=user_id,
            session=session,
            words=active.words,
            struggles=active.struggles,
            completed=False,
        )
        return replacement

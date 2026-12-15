"""Unit & repository tests for Star Jar, Family Wishes, and Continue Learning persistence."""

from __future__ import annotations

from pathlib import Path

import pytest
from qinzi_hub.domain.models import (
    EarnedSticker,
    IllustratedStorybook,
    IllustratedStoryPage,
    LearningAttempt,
)
from qinzi_hub.domain.progress import (
    merge_theater_completed_shows,
    sanitize_cursor,
)
from qinzi_hub.domain.stars import (
    compute_capped_delta,
    compute_star_jar_stage,
    compute_starter_backfill_stars,
)
from qinzi_hub.repository.progress_store import ProgressRepository
from qinzi_hub.repository.sqlite_conn import open_sqlite_connection
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.repository.stars_store import InsufficientStarsError, StarsRepository
from qinzi_hub.repository.storybook_store import StorybookRepository


def test_pure_star_jar_stages_caps_and_backfill_rules() -> None:
    assert compute_star_jar_stage(0).title_zh == "小小星光芽"
    assert compute_star_jar_stage(9).next_milestone == 10
    assert compute_star_jar_stage(10).title_zh == "闪烁星星罐"
    assert compute_star_jar_stage(30).title_zh == "彩虹星河瓶"
    assert compute_star_jar_stage(60).title_zh == "月亮魔法灯"
    s120 = compute_star_jar_stage(120)
    assert s120.title_zh == "星空探险家"
    assert s120.current_in_stage == 20 and s120.next_milestone == 150

    assert compute_capped_delta(5, source="math_lab", today_source_earned=0, apply_daily_cap=True) == (1, False)
    assert compute_capped_delta(1, source="math_lab", today_source_earned=15, apply_daily_cap=True) == (0, True)
    assert compute_capped_delta(2, source="storybook_read", today_source_earned=5, apply_daily_cap=True) == (1, True)
    assert compute_capped_delta(10, source="parent_bonus", today_source_earned=50, apply_daily_cap=False) == (10, False)

    total, reason = compute_starter_backfill_stars(mastered_skills=4, storybook_count=2, sticker_count=1)
    assert total == 17
    assert "4项技能" in reason and "2本绘本" in reason and "1幅画作" in reason
    assert compute_starter_backfill_stars(mastered_skills=0, storybook_count=0, sticker_count=0) == (0, "")


def test_pure_cursor_sanitization_and_theater_show_merge() -> None:
    clean = sanitize_cursor(
        {
            "book_id": "  bk-1  ",
            "page_idx": 3,
            "unknown_secret": "drop-me",
            "collected_props": ["apple", "apple", "bear"],
        }
    )
    assert clean == {"book_id": "bk-1", "page_idx": 3, "collected_props": ["apple", "bear"]}
    merged = merge_theater_completed_shows(
        {"completed_show_ids": ["fruit_shop", "dino_picnic"]},
        {"act_number": 2, "completed_show_ids": ["dino_picnic", "magic_bus"]},
    )
    assert merged["act_number"] == 2
    assert merged["completed_show_ids"] == ["fruit_shop", "dino_picnic", "magic_bus"]


def test_stars_repo_idempotency_caps_wishes_backfill_isolation_and_cascade(tmp_path: Path) -> None:
    db = tmp_path / "stars.db"
    learner_repo = SQLiteLearnerRepository(db)
    book_store = StorybookRepository(db)
    stars = StarsRepository(db)
    progress = ProgressRepository(db)

    alice_child = learner_repo.create_child("alice", display_name="姐姐", age_years=6.0, mode="explorer")
    bob_child = learner_repo.create_child("bob", display_name="弟弟", age_years=3.5, mode="director")

    # Seed pre-existing achievements for starter backfill
    for _ in range(3):
        learner_repo.record_attempt(
            "alice", LearningAttempt(child_id=alice_child.id, domain="math", skill_id="count_1_5", correct=True)
        )
    learner_repo.save_sticker(
        "alice",
        EarnedSticker(
            id="st-1",
            child_id=alice_child.id,
            english_phrase="two yellow ducks",
            icon_key="duck",
            color_hex="#F2B01E",
            created_at="2026-12-10T10:00:00",
        ),
    )
    book_store.save_book(
        "alice",
        IllustratedStorybook(
            id="bk-1",
            child_id=alice_child.id,
            title_en="Sun",
            title_zh="小太阳",
            protagonist="小兔",
            theme="友谊",
            pages=[IllustratedStoryPage(page_number=1, english_text="Hi", chinese_caption="你好")],
            created_at="2026-12-10T10:00:00",
        ),
    )
    # 1 mastered skill (+2) + 1 book (+3) + 1 sticker (+3) = 8 starter stars
    assert stars.backfill_child_starter_stars("alice", alice_child.id) == 8
    assert stars.backfill_child_starter_stars("alice", alice_child.id) == 0  # idempotent
    # Historical backfill must NOT inflate today_earned
    after_backfill = stars.get_summary("alice", alice_child.id)
    assert after_backfill.total_earned == 8 and after_backfill.today_earned == 0

    # Idempotent live award
    r1 = stars.award_stars(
        "alice",
        alice_child.id,
        delta=2,
        source="storybook_read",
        source_key="storybook:read:bk-1:2026-12-11",
        reason_zh="读完《小太阳》",
        apply_daily_cap=True,
    )
    assert r1.awarded and r1.delta_applied == 2 and r1.summary.available_stars == 10
    assert r1.summary.today_earned == 2
    r2 = stars.award_stars(
        "alice",
        alice_child.id,
        delta=2,
        source="storybook_read",
        source_key="storybook:read:bk-1:2026-12-11",
        reason_zh="读完《小太阳》",
        apply_daily_cap=True,
    )
    assert not r2.awarded and r2.duplicate and r2.summary.available_stars == 10

    # Default 3 wishes seeded; deleting one keeps it deleted
    wishes = stars.list_wishes("alice", alice_child.id)
    assert len(wishes) == 3
    first_wish = wishes[0]  # cost 10
    assert stars.delete_wish("alice", alice_child.id, wishes[2].id)
    assert len(stars.list_wishes("alice", alice_child.id)) == 2

    # Redeem affordable wish (cost 10) -> available drops to 0, total_earned stays 10
    redeemed, after_summary = stars.redeem_wish("alice", alice_child.id, first_wish.id)
    assert redeemed.redeemed_count == 1
    assert after_summary.available_stars == 0
    assert after_summary.total_earned == 10
    assert after_summary.total_spent == 10

    # Redeeming again without enough stars raises InsufficientStarsError
    with pytest.raises(InsufficientStarsError):
        stars.redeem_wish("alice", alice_child.id, first_wish.id)

    # Custom wish CRUD & tenant isolation
    custom = stars.create_wish("alice", alice_child.id, title_zh="周末看恐龙展", cost_stars=25, icon_key="dino")
    updated = stars.update_wish("alice", alice_child.id, custom.id, cost_stars=20)
    assert updated.cost_stars == 20
    with pytest.raises(KeyError):
        stars.get_summary("bob", alice_child.id)
    with pytest.raises(KeyError):
        stars.redeem_wish("bob", alice_child.id, custom.id)

    # Progress repository & theater union merge
    progress.upsert_resume_state(
        "alice",
        alice_child.id,
        studio="forest_theater",
        title_zh="森林小剧场",
        subtitle_zh="《水果小店》第 2/3 幕",
        cursor={"scenario_id": "fruit_shop", "act_number": 2, "completed_show_ids": ["fruit_shop"]},
    )
    progress.upsert_resume_state(
        "alice",
        alice_child.id,
        studio="forest_theater",
        title_zh="森林小剧场",
        subtitle_zh="《恐龙野餐》第 1/3 幕",
        cursor={"scenario_id": "dino_picnic", "act_number": 1},
    )
    bundle = progress.get_child_resume_bundle("alice", alice_child.id)
    assert bundle.latest is not None and bundle.latest.studio == "forest_theater"
    assert bundle.theater_completed_shows == ["fruit_shop"]

    progress.save_active_mission(
        "alice",
        alice_child.id,
        session_id="sess-ancient",
        track="math",
        session_date="2020-01-01",
        payload_json='{"old":true}',
        current_step_idx=0,
    )
    progress.save_active_mission(
        "alice",
        alice_child.id,
        session_id="sess-test1",
        track="math",
        session_date="2026-12-11",
        payload_json='{"ok":true}',
        current_step_idx=2,
    )
    assert progress.load_mission_by_id("alice", "sess-ancient") is None
    assert progress.load_mission_by_id("alice", "sess-test1") is not None
    with pytest.raises(KeyError):
        progress.get_child_resume_bundle("bob", alice_child.id)

    # Cascade deletion removes all 4 new child-owned tables without touching bob
    learner_repo.delete_child("alice", alice_child.id)
    with open_sqlite_connection(db) as conn:
        for tbl in ("star_events", "star_wishes", "learning_resume_state", "active_missions"):
            count = conn.execute(
                f"SELECT COUNT(*) FROM {tbl} WHERE user_id = 'alice' AND child_id = ?",
                (alice_child.id,),
            ).fetchone()[0]
            assert count == 0
    assert learner_repo.get_child("bob", bob_child.id).id == bob_child.id


def test_star_reads_do_not_take_write_lock_when_wishes_exist(tmp_path: Path) -> None:
    db = tmp_path / "stars_read.db"
    learner_repo = SQLiteLearnerRepository(db)
    stars = StarsRepository(db)
    child = learner_repo.create_child("alice", display_name="姐姐", age_years=6.0, mode="explorer")
    assert len(stars.list_wishes("alice", child.id)) == 3
    with open_sqlite_connection(db) as writer:
        writer.execute("BEGIN IMMEDIATE")
        summary = stars.get_summary("alice", child.id)
        wishes = stars.list_wishes("alice", child.id)
        summaries = stars.get_summaries_for_children("alice", [child.id])
    assert summary.available_stars == 0
    assert len(wishes) == 3
    assert summaries[child.id].child_id == child.id
    fresh = learner_repo.create_child("alice", display_name="弟弟", age_years=4.0, mode="director")
    seeded = stars.get_summaries_for_children("alice", [child.id, fresh.id])
    assert seeded[fresh.id].child_id == fresh.id
    assert len(stars.list_wishes("alice", fresh.id)) == 3

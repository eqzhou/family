"""Tests for incremental bilingual TTS sync planning and mounted /api/bedtime/* integration."""

from __future__ import annotations

from pathlib import Path

from auth_api_support import accounts, add_child
from early_learning.english_engine.tts_sync_plan import (
    collect_shared_curriculum_plan,
    collect_user_content_plan,
    compute_missing_clips,
    scan_local_cache_digests,
    summarize_cache_coverage,
)
from qinzi_hub.domain.models import EarnedSticker, IllustratedStorybook, IllustratedStoryPage
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.repository.storybook_store import StorybookRepository


def test_tts_sync_plan_separates_shared_and_user_buckets_and_computes_delta(tmp_path: Path) -> None:
    db_path = tmp_path / "sync.db"
    learner_repo = SQLiteLearnerRepository(db_path)
    book_store = StorybookRepository(db_path)
    child_a = learner_repo.create_child(
        "usr_alpha", display_name="A宝", age_years=5, mode="explorer", avatar_emoji="🌟"
    )
    child_b = learner_repo.create_child(
        "usr_beta", display_name="B宝", age_years=5, mode="explorer", avatar_emoji="🌟"
    )

    book_store.save_book(
        "usr_alpha",
        IllustratedStorybook(
            id="book-a1",
            child_id=child_a.id,
            title_en="Starry Pond",
            title_zh="星空池塘",
            protagonist="duck",
            theme="bedtime:paper_boat:calm",
            status="ready",
            pages=[
                IllustratedStoryPage(
                    page_number=1,
                    english_text="Sweet dreams duck.",
                    chinese_caption="小黄鸭晚安啦。",
                )
            ],
            created_at="2026-12-11T20:00:00+08:00",
        ),
    )
    learner_repo.save_sticker(
        "usr_beta",
        EarnedSticker(
            id="stk-b1",
            child_id=child_b.id,
            english_phrase="three blue frogs",
            icon_key="frog",
            color_hex="#3B82F6",
            created_at="2026-12-11T10:00:00+08:00",
        ),
    )

    shared_plan = collect_shared_curriculum_plan(include_counting_digits=True)
    user_plan = collect_user_content_plan(db_path)
    assert any(c.engine == "openai" and c.scope == "shared" for c in shared_plan)
    assert any(c.engine == "local_zh" and c.scope == "shared" for c in shared_plan)

    alpha_clips = [c for c in user_plan if c.bucket_key == "usr_alpha"]
    beta_clips = [c for c in user_plan if c.bucket_key == "usr_beta"]
    assert {c.speed for c in alpha_clips if c.source_tag == "storybook_zh"} == {1.0, 0.8}
    assert {c.speed for c in alpha_clips if c.source_tag == "storybook_en"} == {1.0, 0.8}
    assert len(beta_clips) == 1 and beta_clips[0].text == "three blue frogs"

    # Simulate partial disk cache: populate 1 shared file + all beta clips
    cache_root = tmp_path / "tts_cache"
    (cache_root / "_shared").mkdir(parents=True)
    (cache_root / "usr_beta").mkdir(parents=True)
    (cache_root / "_shared" / f"{shared_plan[0].digest}.mp3").write_bytes(b"M" * 1024)
    (cache_root / "usr_beta" / f"{beta_clips[0].digest}.mp3").write_bytes(b"M" * 1024)

    existing = scan_local_cache_digests(cache_root)
    full_plan = [*shared_plan, *user_plan]
    missing = compute_missing_clips(full_plan, existing_by_bucket=existing)
    assert all(c.bucket_key != "usr_beta" for c in missing)
    assert all(c.digest != shared_plan[0].digest for c in missing)

    coverage = {s.bucket: s for s in summarize_cache_coverage(full_plan, existing_by_bucket=existing)}
    assert coverage["usr_beta"].hit_ratio == 1.0
    assert coverage["_shared"].present == 1
    assert coverage["usr_alpha"].missing_local_zh == 2


def test_mounted_bedtime_router_shares_storybook_store_with_main_app(tmp_path: Path) -> None:
    _, alice, bob, _, _, _ = accounts(tmp_path)
    child_id = add_child(bob)

    created = bob.post(
        f"/api/bedtime/{child_id}/tales",
        json={"series_id": "sleepy_bear", "child_day_memory": "今天画了彩虹"},
    )
    assert created.status_code == 201
    book_id = created.json()["book"]["id"]

    # Bedtime story is immediately visible on the shared family bookshelf too
    books = bob.get(f"/api/storybooks/{child_id}").json()
    assert any(b["id"] == book_id for b in books)

    # Tenant isolation holds on mounted bedtime endpoints
    assert alice.get(f"/api/bedtime/{child_id}/playlist").status_code == 404

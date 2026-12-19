"""Focused regression tests for Slice W1A deliverables."""

from __future__ import annotations

from pathlib import Path
from types import SimpleNamespace

from auth_api_support import accounts, add_child
from early_learning.math_engine.generator import build_problem
from early_learning.orchestrator.printable_builder import _to_printable_math_item
from qinzi_hub.domain.models import (
    ChildProfile,
    IllustratedStorybook,
    IllustratedStoryPage,
    LearningAttempt,
    ParentReport,
)
from qinzi_hub.domain.stars import StarWish, pick_next_wish
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.repository.storybook_store import StorybookRepository
from story_nest.generator import generate_bedtime_tale
from tiny_steps.api.routes import build_growth_album_router
from tiny_steps.service import GrowthMilestoneStore, assemble_growth_album


def test_printable_math_mappings_fix_spoilers_and_special_kinds() -> None:
    bond_prob = build_problem("bonds_10", difficulty=1, seed=7)
    bond = _to_printable_math_item(bond_prob)
    assert bond.print_kind == "bond"
    assert bond.visual_payload["whole"] == 10
    assert bond.visual_payload["part_b_blank"] is True
    assert "[  ]" in bond.equation_display

    line_prob = build_problem("number_line_hop", difficulty=2, seed=11)
    line = _to_printable_math_item(line_prob)
    assert line.print_kind == "number_line"
    assert line.visual_payload["line_max"] == 20
    assert line.visual_payload["direction"] in ("left", "right")
    assert int(line.visual_payload["delta"]) > 0

    for seed in range(1, 30):
        shop_prob = build_problem("mini_shop_coins", difficulty=2, seed=seed)
        shop = _to_printable_math_item(shop_prob)
        assert shop.print_kind == "coins"
        assert "coin_options" in shop.visual_payload
        mode = shop.visual_payload["coins_mode"]
        if mode == "make_change":
            assert shop.equation_display == f"付 {shop.visual_payload['paid_amount']} 元，找回 [  ] 元"
        else:
            assert str(shop.visual_payload["price"]) not in shop.equation_display

    bal = _to_printable_math_item(build_problem("balance_logic", difficulty=1, seed=5))
    assert bal.print_kind == "balance"
    assert bal.visual_payload["left_total"] > bal.visual_payload["right_known"]

    cmp_item = _to_printable_math_item(build_problem("compare_diff", difficulty=1, seed=9))
    assert cmp_item.print_kind == "compare_lr"
    assert "left_count" in cmp_item.visual_payload and "right_count" in cmp_item.visual_payload

    fs = _to_printable_math_item(build_problem("fair_share", difficulty=1, seed=13))
    assert fs.print_kind == "fair_share"
    assert fs.visual_payload["groups"] == 2
    assert fs.count_b == 0
    assert fs.count_a == fs.visual_payload["total_count"]

    pat = _to_printable_math_item(build_problem("pattern_ab", difficulty=2, seed=19))
    assert pat.print_kind == "pattern"
    assert len(pat.visual_payload["sequence_icons"]) >= 4

    brk = _to_printable_math_item(build_problem("break_ten_sub", difficulty=1, seed=21))
    assert brk.print_kind == "ten_frame"
    assert brk.visual_payload["frame_cells"] == 20
    assert int(brk.visual_payload["cross_out_count"]) > 0

    mk = _to_printable_math_item(build_problem("make_ten_add", difficulty=1, seed=23))
    assert mk.print_kind == "ten_frame" and mk.visual_payload["frame_cells"] == 20

    pv = _to_printable_math_item(build_problem("place_value_20", difficulty=1, seed=29))
    assert pv.print_kind == "ten_frame" and pv.visual_payload["frame_cells"] == 20


def test_printable_templates_match_pairs_difficulty_and_complete_checkin(tmp_path: Path) -> None:
    _, alice, bob, _, member, _ = accounts(tmp_path)
    child = add_child(bob)

    both = bob.get(f"/api/printable/{child}", params={"seed": 42, "subject": "both", "difficulty": 2})
    assert both.status_code == 200
    body = both.json()
    assert body["difficulty"] == 2
    pairs = body["english_match_pairs"]
    assert pairs is not None and len(pairs["left_items"]) == 4 and len(pairs["right_items"]) == 4
    left_ids = [w["id"] for w in pairs["left_items"]]
    right_ids = [w["word_id"] for w in pairs["right_items"]]
    assert left_ids != right_ids
    assert set(left_ids) == set(right_ids)
    code_to_word = {r["code"]: r["word_id"] for r in pairs["right_items"]}
    for ans in pairs["answer_pairs"]:
        assert code_to_word[ans["right_code"]] == ans["word_id"]

    tracing = bob.get(f"/api/printable/{child}", params={"subject": "tracing", "difficulty": 1}).json()
    nums = [t for t in tracing["tracing_items"] if t["kind"] == "number"]
    letters = [t for t in tracing["tracing_items"] if t["kind"] == "letter"]
    assert len(nums) == 21 and nums[0]["glyph"] == "0" and nums[-1]["glyph"] == "20"
    assert len(letters) == 26 and letters[0]["glyph"] == "A" and letters[-1]["glyph"] == "Z"

    spatial = bob.get(f"/api/printable/{child}", params={"subject": "spatial", "difficulty": 2}).json()
    kinds = {s["kind"] for s in spatial["spatial_items"]}
    assert kinds == {"cvc_initial", "clock_draw", "mirror_grid"}
    assert any(a["section"] == "spatial" for a in spatial["answer_key"])

    # Check-in awards +3 idempotently per (date, seed), caps at 6/day, records skills once
    c1 = bob.post(
        f"/api/children/{child}/printable/complete",
        json={"seed": 100, "worksheet_date": "2026-12-19", "skill_ids": ["bonds_5", "cat"]},
    )
    assert c1.status_code == 200
    d1 = c1.json()
    assert d1["awarded"] is True and d1["stars_earned"] == 3
    assert set(d1["practiced_skills"]) == {"bonds_5", "cat"}

    dup = bob.post(
        f"/api/children/{child}/printable/complete",
        json={"seed": 100, "worksheet_date": "2026-12-19", "skill_ids": ["bonds_5"]},
    ).json()
    assert dup["awarded"] is False and dup["duplicate"] is True and dup["stars_earned"] == 0

    c2 = bob.post(
        f"/api/children/{child}/printable/complete",
        json={"seed": 101, "worksheet_date": "2026-12-19", "skill_ids": []},
    ).json()
    assert c2["awarded"] is True and c2["stars_earned"] == 3

    c3 = bob.post(
        f"/api/children/{child}/printable/complete",
        json={"seed": 102, "worksheet_date": "2026-12-19", "skill_ids": []},
    ).json()
    assert c3["awarded"] is False and c3["capped"] is True and c3["stars_earned"] == 0

    # Cross-tenant denied
    assert alice.post(f"/api/children/{child}/printable/complete", json={"seed": 999}).status_code == 404
    assert alice.get(f"/api/printable/{child}", params={"subject": "tracing"}).status_code == 404

    repo = SQLiteLearnerRepository(tmp_path / "api.db")
    mastery = {m.skill_id: m for m in repo.list_mastery(member["id"], child)}
    assert mastery["bonds_5"].total_attempts == 1
    assert mastery["cat"].listen_count == 1


def test_storybook_kind_filter_and_bedtime_language_mode(tmp_path: Path) -> None:
    _, _, bob, _, member, _ = accounts(tmp_path)
    child = add_child(bob)
    book_store = StorybookRepository(tmp_path / "api.db")
    book_store.save_book(
        member["id"],
        IllustratedStorybook(
            id="pic-1",
            child_id=child,
            title_en="Sun Cat",
            title_zh="太阳小猫",
            protagonist="cat",
            theme="friendship",
            pages=[IllustratedStoryPage(page_number=1, english_text="Hi cat", chinese_caption="你好小猫")],
            created_at="2026-12-19T10:00:00",
        ),
    )
    book_store.save_book(
        member["id"],
        IllustratedStorybook(
            id="bed-1",
            child_id=child,
            title_en="Moon Bunny",
            title_zh="月光小兔",
            protagonist="bunny",
            theme="bedtime:moon_bunny:calm",
            pages=[IllustratedStoryPage(page_number=1, english_text="Goodnight", chinese_caption="晚安")],
            created_at="2026-12-19T20:00:00",
        ),
    )
    assert len(bob.get(f"/api/storybooks/{child}").json()) == 2
    assert [b["id"] for b in bob.get(f"/api/storybooks/{child}?kind=storybook").json()] == ["pic-1"]
    assert [b["id"] for b in bob.get(f"/api/storybooks/{child}?kind=bedtime").json()] == ["bed-1"]

    seen_prompts: list[str] = []

    class CapturingGateway:
        def complete_structured(self, *, tier, system_prompt, user_prompt, response_model):
            seen_prompts.append(f"{system_prompt}\n{user_prompt}")
            return None

    profile = ChildProfile(
        id=child, display_name="乐乐", age_years=5.0, mode="explorer", avatar_emoji="🌙"
    )
    generate_bedtime_tale(
        user_id=member["id"],
        child=profile,
        book_store=book_store,
        gateway=CapturingGateway(),  # type: ignore[arg-type]
        series_id="moon_bunny",
        language_mode="en",
    )
    assert "纯英文晚安模式" in seen_prompts[0]
    assert "语言模式：en" in seen_prompts[0]


def test_pick_next_wish_prioritizes_affordable_and_marks_ready() -> None:
    wishes = [
        StarWish(id="w1", child_id="c1", title_zh="小故事", cost_stars=5, created_at="1", updated_at="1"),
        StarWish(id="w2", child_id="c1", title_zh="公园玩", cost_stars=15, created_at="2", updated_at="2"),
        StarWish(id="w3", child_id="c1", title_zh="恐龙展", cost_stars=30, created_at="3", updated_at="3"),
    ]
    none_ready = pick_next_wish(wishes, 3)
    assert none_ready is not None and none_ready.id == "w1" and none_ready.ready_to_redeem is False

    one_ready = pick_next_wish(wishes, 10)
    assert one_ready is not None and one_ready.id == "w1" and one_ready.ready_to_redeem is True

    two_ready = pick_next_wish(wishes, 20)
    assert two_ready is not None and two_ready.id == "w2" and two_ready.ready_to_redeem is True


def test_growth_album_labels_count_alignment_and_untruncated_redeems(tmp_path: Path) -> None:
    db = tmp_path / "album.db"
    repo = SQLiteLearnerRepository(db)
    stars = StarsRepository(db)
    book_store = StorybookRepository(db)
    milestone_store = GrowthMilestoneStore(db)
    child = repo.create_child("u1", display_name="果果", age_years=5.5, mode="explorer")

    # Seed skill mastery with level >= 2 for newly added labels
    for sid, domain in (
        ("reverse_story", "math"),
        ("fair_share", "math"),
        ("toddler_en_chant", "english"),
        ("illustrated_storybook", "english"),
    ):
        for _ in range(6):
            repo.record_attempt("u1", LearningAttempt(child_id=child.id, domain=domain, skill_id=sid, correct=True))

    # Add raw vocab word (not a friendly badge) to verify count alignment
    for _ in range(6):
        repo.record_attempt("u1", LearningAttempt(child_id=child.id, domain="english", skill_id="apple", correct=True))

    # Grant stars, redeem a wish, then push 50 newer generic star events
    stars.award_stars("u1", child.id, delta=20, source="parent_bonus", reason_zh="初始奖励")
    wishes = stars.list_wishes("u1", child.id)
    stars.redeem_wish("u1", child.id, wishes[0].id)
    for i in range(50):
        stars.award_stars("u1", child.id, delta=1, source="math_lab", reason_zh=f"练习 #{i}")

    # Direct router-style call uses list_wish_redeem_events
    redeem_events = stars.list_wish_redeem_events("u1", child.id, limit=200)
    assert len(redeem_events) == 1

    book_store.save_book(
        "u1",
        IllustratedStorybook(
            id="bed-9",
            child_id=child.id,
            title_en="Night Owl",
            title_zh="晚安猫头鹰",
            protagonist="owl",
            theme="bedtime:lantern_owl:calm",
            pages=[IllustratedStoryPage(page_number=1, english_text="Sleep well", chinese_caption="晚安")],
            created_at="2026-12-19T21:00:00",
        ),
    )

    album = assemble_growth_album(
        child=child,
        milestones=milestone_store.list_milestones("u1", child.id),
        stickers=[],
        books=book_store.list_books("u1", child.id),
        mastery=repo.list_mastery("u1", child.id),
        star_events=redeem_events,
    )
    badge_titles = [e.title_zh for e in album.entries if e.kind == "skill_badge"]
    assert album.mastered_skill_count == len(badge_titles) == 4
    assert any("逆向还原求原来" in t for t in badge_titles)
    assert any("公平分一半" in t for t in badge_titles)
    assert any("宝宝英语歌谣" in t for t in badge_titles)
    assert any("AI 短篇绘本" in t for t in badge_titles)
    assert any(e.kind == "wish_redeemed" for e in album.entries)
    bed_entry = next(e for e in album.entries if e.book_id == "bed-9")
    assert bed_entry.is_bedtime is True

    # Ensure router wires list_wish_redeem_events cleanly
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    app = FastAPI()
    principal = SimpleNamespace(user_id="u1", is_legacy_owner=True)
    app.include_router(
        build_growth_album_router(
            repo=repo,
            milestone_store=milestone_store,
            book_store=book_store,
            require_principal_dep=lambda: principal,
            verify_csrf_dep=lambda: None,
            stars_store=stars,
        )
    )
    res = TestClient(app).get(f"/api/growth-album/{child.id}")
    assert res.status_code == 200
    assert any(e["kind"] == "wish_redeemed" for e in res.json()["entries"])


def test_same_day_parent_reports_merge_math_and_english(tmp_path: Path) -> None:
    repo = SQLiteLearnerRepository(tmp_path / "reports.db")
    child = repo.create_child("u1", display_name="姐姐", age_years=6.0, mode="explorer")
    repo.save_report(
        "u1",
        ParentReport(
            child_id=child.id,
            report_date="2026-12-19",
            summary_headline="完成了数学思维专训",
            strengths=["顺利体验了数学【5 的分合】"],
            focus_points=["节奏轻松自然，顺着孩子兴趣每天玩一会儿就好"],
            dinner_table_prompts=["数碗筷"],
            practiced_skills=["bonds_5"],
            track_summaries=["完成了数学思维专训"],
        ),
    )
    repo.save_report(
        "u1",
        ParentReport(
            child_id=child.id,
            report_date="2026-12-19",
            summary_headline="完成了英语听说专训",
            strengths=["磨耳朵并接触了英语词：apple"],
            focus_points=["【apple】明天再听一遍"],
            dinner_table_prompts=["指水果说 apple"],
            english_words=["apple"],
            track_summaries=["完成了英语听说专训"],
        ),
    )
    merged = repo.get_latest_report("u1", child.id)
    assert merged is not None
    assert "数学" in merged.summary_headline and "英语" in merged.summary_headline
    assert merged.practiced_skills == ["bonds_5"]
    assert merged.english_words == ["apple"]
    assert len(merged.track_summaries) == 2
    assert len(merged.strengths) == 2
    assert merged.focus_points == ["【apple】明天再听一遍"]
    assert merged.dinner_table_prompts == ["数碗筷", "指水果说 apple"]

"""Focused regression tests for security, DB integrity, domain & contract fixes."""

from __future__ import annotations

from pathlib import Path

from auth_api_support import CSRF, accounts, add_child
from auth_test_support import authenticated_client, create_seeded_app
from early_learning.api.body_limit import MaxBodySizeMiddleware
from early_learning.english_engine.director_math_deck import swap_one_living_room_math_card
from early_learning.english_engine.roleplay_helpers import extract_choice_anchor
from early_learning.math_engine.generator import build_problem
from early_learning.orchestrator.printable_builder import _to_printable_math_item
from fastapi import FastAPI, File, Request, UploadFile
from fastapi.testclient import TestClient
from qinzi_hub.domain.models import (
    ChildProfile,
    IllustratedStorybook,
    IllustratedStoryPage,
    LearningAttempt,
)
from qinzi_hub.repository.achievement_store import AchievementStore, collect_child_metrics
from qinzi_hub.repository.media_store import MediaInUseError, MediaStore
from qinzi_hub.repository.sqlite_conn import open_sqlite_connection
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.repository.stars_store import StarsRepository
from qinzi_hub.repository.storybook_store import StorybookRepository
from qinzi_hub.time_utils import app_today
from story_nest.domain import BEDTIME_SERIES, BEDTIME_SOOTHE_BY_ID
from story_nest.memory_helpers import book_matches_bedtime_key, build_offline_bedtime_tale

VALID_PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 16


def test_body_limit_chunked_and_spoofed_content_length_return_413() -> None:
    app = FastAPI()

    @app.middleware("http")
    async def wrap(request: Request, call_next):
        return await call_next(request)

    app.add_middleware(MaxBodySizeMiddleware, default_limit_bytes=1024)

    @app.post("/echo")
    async def echo(request: Request) -> dict[str, int]:
        return {"size": len(await request.body())}

    @app.post("/upload")
    async def upload(file: UploadFile = File(...)) -> dict[str, int]:  # noqa: B008
        return {"size": len(await file.read())}

    client = TestClient(app)

    def chunk_gen():
        yield b"x" * 900
        yield b"y" * 400

    assert client.post("/echo", content=chunk_gen()).status_code == 413
    assert client.post("/echo", content=b"a" * 2000, headers={"Content-Length": "10"}).status_code == 413
    assert (
        client.post(
            "/upload",
            content=chunk_gen(),
            headers={"Content-Type": "multipart/form-data; boundary=abc"},
        ).status_code
        == 413
    )


def test_parent_unlock_rate_limits_wrong_pin(tmp_path: Path) -> None:
    _, alice, _, _, _, _ = accounts(tmp_path)
    child_id = add_child(alice)
    codes = [
        alice.post(
            "/api/parent/unlock",
            json={"child_id": child_id, "pin": "0000", "bonus_seconds": 60},
        ).status_code
        for _ in range(7)
    ]
    assert 429 in codes


def test_lab_record_skill_whitelist(tmp_path: Path) -> None:
    app = create_seeded_app(db_path=tmp_path / "wl.db", access_passcode="")
    client = authenticated_client(app)
    assert client.post("/api/math-labs/sister/record", json={"skill_id": "fake_skill_xyz"}).status_code == 422
    assert client.post("/api/english/sister/lab/record", json={"skill_id": "fake_eng_xyz"}).status_code == 422
    assert client.post("/api/math-labs/sister/record", json={"skill_id": "flash_subitize"}).status_code == 200
    assert client.post("/api/english/sister/lab/record", json={"skill_id": "apple"}).status_code == 200


def test_break_ten_sub_never_raises_across_seeds() -> None:
    for diff in (1, 2):
        for seed in range(200):
            prob = build_problem("break_ten_sub", difficulty=diff, seed=seed)
            assert int(prob.expected_answer) >= 1


def test_printable_builder_no_spoilers_and_keeps_subfields() -> None:
    sub_prob = build_problem("balance_substitute", difficulty=2, seed=3)
    sub_item = _to_printable_math_item(sub_prob)
    assert sub_item.visual_payload["left_total"] == 0
    assert sub_item.visual_payload["substitute_ratio"] > 0

    for seed in range(50):
        shop = build_problem("mini_shop_coins", difficulty=2, seed=seed)
        if shop.visual_spec.shop_mode == "cart_two":
            item = _to_printable_math_item(shop)
            assert item.visual_payload["second_item_name"]
            assert item.visual_payload["second_price"] > 0
            break


def test_story_nest_soothe_not_truncated_and_isolated() -> None:
    child = ChildProfile(id="c1", display_name="乐乐", age_years=5.0, mode="explorer", avatar_emoji="🐰")
    soothe = BEDTIME_SOOTHE_BY_ID["soothe_dark"]
    _, _, pages = build_offline_bedtime_tale(
        child=child, series=BEDTIME_SERIES[0], day_memory="", episode_num=1, soothe_theme=soothe
    )
    assert soothe.guidance_zh.rstrip("。") in pages[2].chinese_caption

    soothe_book = IllustratedStorybook(
        id="b1", child_id="c1", title_en="T", title_zh="T", protagonist="月光小兔绵绵",
        setting_en="s", theme="bedtime:soothe_dark", created_at="2026-12-19T20:00:00+08:00",
        pages=[IllustratedStoryPage(page_number=1, english_text="hi", chinese_caption="你好")],
    )
    assert book_matches_bedtime_key(soothe_book, "soothe_dark", "月光小兔绵绵") is True
    assert book_matches_bedtime_key(soothe_book, "moon_bunny", "月光小兔绵绵") is False


def test_roleplay_anchor_and_math_swap_guards() -> None:
    assert extract_choice_anchor(["Let's go to the pond!"]) == "pond"
    assert extract_choice_anchor(["Let's bring an apple!"]) == "apple"
    assert extract_choice_anchor(["Fish, come with me!"]) == "fish"
    swapped = swap_one_living_room_math_card(
        slot_index=0, scene="kitchen", current_title="分点心",
        exclude_titles=["分点心", "餐具配对", "水果排排队", "比一比哪杯多"], seed=1,
    )
    assert swapped.title_zh != "分点心"


def test_shared_outing_media_refs_and_achievement_metrics(tmp_path: Path) -> None:
    _, alice, _, admin, _, _ = accounts(tmp_path)
    child_a = add_child(alice)
    child_b = alice.post(
        "/api/parent/children",
        json={"display_name": "弟弟", "age_years": 4.0, "mode": "explorer"},
    ).json()["id"]
    upload = alice.post(
        "/api/media/upload",
        data={"child_id": child_a, "kind": "photo"},
        files={"file": ("trip.png", VALID_PNG, "image/png")},
    ).json()
    plan = alice.post(
        "/api/weekend-outing/plans",
        json={"title_zh": "公园野餐", "place_name_zh": "森林公园", "participant_child_ids": [child_a, child_b]},
    ).json()
    done = alice.post(
        f"/api/weekend-outing/plans/{plan['id']}/complete",
        json={"review_rating": 5, "photo_urls": [upload["url"]], "participant_child_ids": [child_a, child_b]},
    )
    assert done.status_code == 200
    assert alice.delete(upload["url"]).status_code == 409

    # Revoking child A's outdoor check-in must keep shared outing photo alive
    moments = alice.get(f"/api/family-moments/{child_a}").json()
    outdoor = next(h for h in moments["habits"] if h["category"] == "outdoor")
    assert alice.delete(f"/api/family-moments/{child_a}/checkins/{outdoor['id']}").status_code == 200
    assert alice.get(upload["url"]).status_code == 200

    # Achievements must not count living_room_en_* / toddler_en_listen or double-count bedtime create
    db_path = tmp_path / "api.db"
    repo = SQLiteLearnerRepository(db_path)
    ach = AchievementStore(db_path)
    books = StorybookRepository(db_path)
    stars = StarsRepository(db_path)
    owner = admin["id"]
    for sid in ("toddler_en_listen", "living_room_en_hunt", "magic_canvas", "micro_story"):
        for _ in range(3):
            repo.record_attempt(owner, LearningAttempt(child_id=child_b, domain="english", skill_id=sid, correct=True))
    album = ach.get_album(owner, child_b)
    assert next(b for b in album.badges if b.id == "vocab_5").progress == 0

    b_obj = IllustratedStorybook(
        id="bed-1", child_id=child_b, title_en="N", title_zh="N", protagonist="兔",
        setting_en="s", theme="bedtime:moon_bunny", created_at="2026-12-19T21:00:00+08:00",
        pages=[IllustratedStoryPage(page_number=1, english_text="sleep", chinese_caption="晚安")],
    )
    books.save_book(owner, b_obj)
    stars.award_stars(owner, child_b, delta=2, source="bedtime_create", source_key="bedtime:create:bed-1", reason_zh="写故事")
    with open_sqlite_connection(db_path) as conn:
        assert collect_child_metrics(conn, owner, child_b).bedtime_count == 1

    # Daily plan bonus revoked when last whole_child check-in is undone (clean child_c)
    child_c = alice.post(
        "/api/parent/children",
        json={"display_name": "妹妹", "age_years": 3.5, "mode": "explorer"},
    ).json()["id"]
    hab_id = alice.get(f"/api/family-moments/{child_c}").json()["habits"][0]["id"]
    chk = alice.post(f"/api/family-moments/{child_c}/checkins", json={"habit_id": hab_id})
    assert chk.status_code == 200
    today_iso = app_today().isoformat()
    stars.award_stars(
        owner, child_c, delta=3, source="daily_plan_bonus",
        source_key=f"daily_plan:{today_iso}", reason_zh="满贯", apply_daily_cap=False,
    )
    rev = alice.delete(f"/api/family-moments/{child_c}/checkins/{hab_id}").json()
    assert rev["stars_reverted"] >= 4
    _ = (CSRF, MediaStore, MediaInUseError)

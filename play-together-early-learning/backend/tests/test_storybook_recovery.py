"""Storybook edition, draft rejection, atomic image merges and restart recovery."""

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from auth_test_support import TEST_USER_ID, authenticated_client
from auth_test_support import create_seeded_app as create_app
from auth_test_support import storybook_repo as StorybookRepository
from early_learning.agents.nuwa_retelling import requests_nuwa_retelling
from early_learning.agents.storybook_script import (
    build_fallback_dynamic_script,
    is_terse_story_script,
)
from qinzi_hub.domain.models import IllustratedStorybook, IllustratedStoryPage
from qinzi_hub.gateway.mock_gateway import DeterministicMockAdapter


def draft() -> IllustratedStorybook:
    return IllustratedStorybook(
        id="book-test",
        child_id="sister",
        title_zh="一本书",
        title_en="A book",
        protagonist="rabbit",
        theme="play",
        created_at="2026-01-01T12:00:00",
        status="illustrating",
        pages=[
            IllustratedStoryPage(page_number=i, english_text="Hello.", chinese_caption="你好。")
            for i in (1, 2, 3)
        ],
    )


def test_concurrent_page_writes_are_merged_and_repaints_take_precedence(tmp_path: Path):
    path = tmp_path / "books.db"
    a, b = StorybookRepository(path), StorybookRepository(path)
    book = draft()
    a.save_book(TEST_USER_ID, book)
    with ThreadPoolExecutor(2) as pool:
        results = [
            pool.submit(store.set_page_image, TEST_USER_ID, "sister", book.id, page, f"page-{page}")
            for store, page in [(a, 1), (b, 2)]
        ]
        for result in results:
            result.result()
    updated, discarded = b.set_page_image(
        TEST_USER_ID, "sister", book.id, 1, "slow-initial", only_if_empty=True
    )
    assert discarded == "slow-initial"
    assert [p.image_url for p in updated.pages] == ["page-1", "page-2", None]
    replaced, discarded = a.set_page_image(TEST_USER_ID, "sister", book.id, 2, "manual-page-2")
    assert discarded == "page-2"
    assert b.finish_illustrating(TEST_USER_ID, "sister", book.id).status == "partial"
    assert b.delete_book(TEST_USER_ID, "sister", book.id).pages == replaced.pages
    assert a.finish_illustrating(TEST_USER_ID, "sister", book.id) is None


def test_restart_exposes_missing_pages_for_manual_repaint(tmp_path: Path):
    db = tmp_path / "restart.db"
    store = StorybookRepository(db)
    book = draft()
    book.pages[0].image_url = "/api/drawings/previous.webp"
    store.save_book(TEST_USER_ID, book)
    with authenticated_client(
        create_app(db_path=db, gateway=DeterministicMockAdapter(), access_passcode="")
    ) as api:
        base = f"/api/storybooks/{book.child_id}/{book.id}"
        interrupted = api.get(base).json()
        assert interrupted["status"] == "partial"
        assert interrupted["pages"][0]["image_url"] == book.pages[0].image_url
        for number in (2, 3):
            result = api.post(f"{base}/pages/{number}/repaint")
            assert result.status_code == 200
        assert result.json()["status"] == "ready"
        assert api.get(result.json()["pages"][2]["image_url"]).status_code == 200


def test_offline_nuwa_edition_and_user_authored_endings(tmp_path: Path):
    assert not requests_nuwa_retelling("女娲补天之后和共工一起旅行")
    script = build_fallback_dynamic_script(custom_idea="画一遍女娲补天的故事")
    captions = "".join(p.chinese_caption for p in script.pages)
    assert "览冥训" in script.split_reason_zh and "共工" not in captions
    assert all(word in captions for word in ("五色石", "神鳌", "黑龙", "芦苇"))
    assert not is_terse_story_script(script)
    idea = "".join(f"小兔子沿着山路走到了第{i}处路标。" for i in range(13)) + "到家了！"
    pasted = build_fallback_dynamic_script(custom_idea=idea)
    assert len(pasted.pages) == 10
    assert "".join(p.chinese_caption for p in pasted.pages).replace(" ", "") == idea


class RepeatedInvalidDraft(DeterministicMockAdapter):
    def __init__(self):
        self.scripts = 0
        self.images = 0

    def complete_structured(self, **kwargs):
        self.scripts += 1
        script = build_fallback_dynamic_script(custom_idea="女娲补天")
        script.pages[-1].chinese_caption = "结束了。"
        return script

    def render_drawing(self, *args, **kwargs):
        self.images += 1
        return super().render_drawing(*args, **kwargs)


def test_persistently_invalid_script_never_enters_the_drawing_queue(tmp_path: Path):
    gateway = RepeatedInvalidDraft()
    app = create_app(db_path=tmp_path / "bad.db", gateway=gateway, access_passcode="")
    with authenticated_client(app) as api:
        response = api.post(
            "/api/storybooks/generate",
            json={"child_id": "sister", "custom_idea": "小熊去散步", "wait_for_images": True},
        )
        assert response.status_code == 502
        assert gateway.scripts == 2 and gateway.images == 0
        assert api.get("/api/storybooks/sister").json() == []


def test_shelf_keeps_older_books_accessible_with_stable_same_second_order(tmp_path: Path):
    db = tmp_path / "shelf.db"
    store = StorybookRepository(db)
    expected = []
    for i in range(30):
        book = draft().model_copy(update={"id": f"book-{i:02d}", "status": "partial"})
        store.save_book(TEST_USER_ID, book)
        expected.insert(0, book.id)
    app = create_app(db_path=db, gateway=DeterministicMockAdapter(), access_passcode="")
    with authenticated_client(app) as api:
        listed = api.get("/api/storybooks/sister").json()
        assert [book["id"] for book in listed] == expected
        old_book = listed[-1]
        assert api.get(f"/api/storybooks/sister/{old_book['id']}").status_code == 200
        # Updating an illustration must preserve the shelf order.
        store.set_page_image(
            TEST_USER_ID, "sister", old_book["id"], 1, "/api/drawings/repaint.webp"
        )
        assert [book["id"] for book in api.get("/api/storybooks/sister").json()] == expected
        assert api.get("/api/storybooks/brother").json() == []

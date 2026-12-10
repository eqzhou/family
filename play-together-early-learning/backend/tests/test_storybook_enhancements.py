"""Missing-page rendering, readable partial reasons, repaint edits and startup recovery."""

from collections.abc import Callable
from pathlib import Path
from types import SimpleNamespace

import pytest
from auth_api_support import LiveMock, accounts, add_child
from early_learning.agents import storybook_studio
from early_learning.agents.storybook_rendering import FAILURE_REASON, QUOTA_REASON
from pytest import MonkeyPatch
from qinzi_hub.domain.models import IllustratedStorybook, IllustratedStoryPage
from qinzi_hub.gateway.env_slots import AuthRuntimeConfig
from qinzi_hub.gateway.image_studio import ImageRenderResult
from qinzi_hub.repository.storybook_store import StorybookRepository


def save_partial(tmp_path: Path, user_id: str, child_id: str) -> IllustratedStorybook:
    store = StorybookRepository(tmp_path / "api.db")
    book = IllustratedStorybook(
        id="book-enhancements",
        child_id=child_id,
        title_zh="小熊",
        title_en="Bear",
        protagonist="bear",
        theme="friendship",
        status="partial",
        partial_reason=FAILURE_REASON,
        character_bible_en="a small brown bear",
        setting_en="sunny garden",
        pages=[
            IllustratedStoryPage(
                page_number=i,
                english_text="A bear plays.",
                chinese_caption="小熊在玩。",
                scene_illustration_en=f"Bear at scene {i}",
                image_url="/api/drawings/kept.webp" if i == 1 else None,
            )
            for i in (1, 2, 3)
        ],
        created_at="2026-12-10T00:00:00",
    )
    store.save_book(user_id, book)
    return book


def test_fill_missing_only_paints_empty_pages_and_ready_is_free(tmp_path: Path) -> None:
    _, alice, bob, admin, _, gateway = accounts(tmp_path)
    child = add_child(alice)
    book = save_partial(tmp_path, admin["id"], child)
    path = f"/api/storybooks/{child}/{book.id}/fill-missing"
    assert bob.post(path, json={"wait_for_images": True}).status_code == 404
    filled = alice.post(path, json={"wait_for_images": True})
    assert filled.status_code == 200
    assert filled.json()["status"] == "ready" and filled.json()["partial_reason"] == ""
    assert filled.json()["pages"][0]["image_url"] == book.pages[0].image_url
    assert gateway.images == 2
    assert alice.post(path).json()["status"] == "ready"
    assert alice.post(path, json={}).status_code == 200
    assert gateway.images == 2
    # All-ready payloads must normalize even stale status/reason without an AI preflight.
    stored = StorybookRepository(tmp_path / "api.db")
    ready = IllustratedStorybook.model_validate(filled.json())
    ready.status, ready.partial_reason = "partial", FAILURE_REASON
    stored.save_book(admin["id"], ready)
    assert alice.post(path).json()["partial_reason"] == ""


def test_background_fill_is_idempotent_while_queued(
    tmp_path: Path, monkeypatch: MonkeyPatch
) -> None:
    _, alice, _, admin, _, gateway = accounts(tmp_path)
    child = add_child(alice)
    book = save_partial(tmp_path, admin["id"], child)
    jobs: list[Callable[[], object]] = []

    class DeferredThread:
        def __init__(self, *, target: Callable[[], object], daemon: bool) -> None:
            self.target = target

        def start(self) -> None:
            jobs.append(self.target)

    monkeypatch.setattr(storybook_studio, "threading", SimpleNamespace(Thread=DeferredThread))
    path = f"/api/storybooks/{child}/{book.id}/fill-missing"
    first = alice.post(path).json()
    assert first["status"] == "illustrating" and first["partial_reason"] == ""
    assert alice.post(path, json={"wait_for_images": True}).json()["status"] == "illustrating"
    assert len(jobs) == 1 and gateway.images == 0
    jobs[0]()
    assert alice.get(path.removesuffix("/fill-missing")).json()["status"] == "ready"
    assert gateway.images == 2


def test_fill_preflight_and_mid_render_quota_reasons(tmp_path: Path) -> None:
    _, alice, _, admin, _, gateway = accounts(tmp_path, AuthRuntimeConfig(user_daily_image_limit=1))
    child = add_child(alice)
    book = save_partial(tmp_path, admin["id"], child)
    path = f"/api/storybooks/{child}/{book.id}"
    filled = alice.post(f"{path}/fill-missing", json={"wait_for_images": True})
    assert filled.status_code == 429 and gateway.images == 1
    detail = alice.get(path).json()
    assert detail["status"] == "partial" and detail["partial_reason"] == QUOTA_REASON
    assert sum(bool(p["image_url"]) for p in detail["pages"]) == 2
    assert alice.post(f"{path}/fill-missing").status_code == 429
    assert alice.get(path).json()["status"] == "partial"


@pytest.mark.parametrize("background", [False, True])
def test_generation_partial_quota_reason(
    tmp_path: Path, background: bool, monkeypatch: MonkeyPatch
) -> None:
    _, alice, _, _, _, gateway = accounts(tmp_path, AuthRuntimeConfig(user_daily_image_limit=1))
    child = add_child(alice)
    jobs: list[Callable[[], object]] = []

    class ImmediateThread:
        def __init__(
            self, *, target: Callable[..., object], kwargs: dict[str, object], daemon: bool
        ) -> None:
            self.target, self.kwargs = target, kwargs

        def start(self) -> None:
            jobs.append(lambda: self.target(**self.kwargs))

    monkeypatch.setattr(storybook_studio, "threading", SimpleNamespace(Thread=ImmediateThread))
    result = alice.post(
        "/api/storybooks/generate",
        json={"child_id": child, "custom_idea": "小熊去散步", "wait_for_images": not background},
    )
    if background:
        assert result.status_code == 200 and len(jobs) == 1
        jobs[0]()
    else:
        assert result.status_code == 429
    books = alice.get(f"/api/storybooks/{child}").json()
    assert books[0]["status"] == "partial" and books[0]["partial_reason"] == QUOTA_REASON
    assert gateway.images == 1


def test_sync_fill_failure_reason_and_repaint_optional_instruction(
    tmp_path: Path, monkeypatch: MonkeyPatch
) -> None:
    _, alice, _, admin, _, _ = accounts(tmp_path)
    child = add_child(alice)
    book = save_partial(tmp_path, admin["id"], child)
    path = f"/api/storybooks/{child}/{book.id}"
    prompts: list[str] = []
    fail = True

    def render(
        self: LiveMock,
        safe_prompt: str,
        *,
        sketch_png_bytes: bytes | None = None,
        slot_offset: int = 0,
    ) -> ImageRenderResult:
        if fail:
            raise TimeoutError("test timeout")
        prompts.append(safe_prompt)
        return ImageRenderResult(image_bytes=b"render", ext="webp")

    monkeypatch.setattr(LiveMock, "render_drawing", render)
    assert alice.post(f"{path}/fill-missing", json={"wait_for_images": True}).status_code == 502
    assert alice.get(path).json()["partial_reason"] == FAILURE_REASON
    assert alice.post(f"{path}/pages/2/repaint").status_code == 502
    fail = False
    for body in (None, {}, {"instruction": "加上蓝色的彩虹"}):
        result = (
            alice.post(f"{path}/pages/2/repaint", json=body)
            if body is not None
            else alice.post(f"{path}/pages/2/repaint")
        )
        assert result.status_code == 200
    assert "加上蓝色的彩虹" in prompts[-1]
    assert "same character identity" in prompts[-1] and "strictly no text" in prompts[-1]
    assert "a small brown bear" in prompts[-1]
    assert alice.post(f"{path}/pages/2/repaint", json={"instruction": "x" * 301}).status_code == 422
    assert alice.post(f"{path}/pages/99/repaint").status_code == 404
    final = alice.post(f"{path}/pages/3/repaint", json={})
    assert final.json()["status"] == "ready" and final.json()["partial_reason"] == ""


def test_recovery_adds_readable_reason_without_losing_existing_images(tmp_path: Path) -> None:
    app, alice, _, admin, _, _ = accounts(tmp_path)
    child = add_child(alice)
    book = save_partial(tmp_path, admin["id"], child)
    book.status, book.partial_reason = "illustrating", ""
    StorybookRepository(tmp_path / "api.db").save_book(admin["id"], book)
    with alice:
        detail = alice.get(f"/api/storybooks/{child}/{book.id}").json()
        assert detail["status"] == "partial" and detail["partial_reason"] == FAILURE_REASON
        assert detail["pages"][0]["image_url"] == book.pages[0].image_url

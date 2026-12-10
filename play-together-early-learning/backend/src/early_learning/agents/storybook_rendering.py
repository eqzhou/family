"""Progressive missing-page rendering and interrupted-book recovery."""

import logging
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Lock
from typing import Protocol

from early_learning.agents.storybook_script import DEFAULT_ART_STYLE_EN
from early_learning.artwork import DrawingCreationError, remove_owned_drawing_file
from qinzi_hub.domain.models import IllustratedStorybook
from qinzi_hub.gateway.llm_gateway import LLMGateway
from qinzi_hub.repository.auth_repo import AuthRepository
from qinzi_hub.repository.sqlite_repo import SQLiteLearnerRepository
from qinzi_hub.repository.storybook_store import StorybookRepository
from qinzi_hub.safety.quota import QuotaExceededError

QUOTA_REASON = "今日 AI 生图额度已达上限，剩余页面暂未绘制"
FAILURE_REASON = "部分页面绘制超时或失败，可点击「补画缺页」继续完成"


_ART_SAFETY_RULES = (
    "Award-winning children's picture book full-bleed illustration, expressive storytelling "
    "composition, rich lighting, consistent character design across every page, "
    "strictly no text, no letters, no Chinese characters, no captions, no watermarks."
)


def compose_art_style(art_style_en: str) -> str:
    chosen = art_style_en.strip() or DEFAULT_ART_STYLE_EN
    return f"{_ART_SAFETY_RULES} Art direction: {chosen}."


class PageRenderer(Protocol):
    def __call__(
        self,
        *,
        user_id: str,
        gateway: LLMGateway,
        prompt: str,
        slot_offset: int,
        filename_stem: str,
        drawings_dir: Path | None,
    ) -> tuple[str | None, str]: ...


def recover_storybooks(
    store: StorybookRepository, repo: SQLiteLearnerRepository, auth: AuthRepository
) -> None:
    store.recover_interrupted_books()
    for user in auth.list_users():
        for child in repo.list_children(user.id):
            _recover_child_books(store, user.id, child.id)


def _recover_child_books(store: StorybookRepository, user_id: str, child_id: str) -> None:
    for book in store.list_books(user_id, child_id):
        if book.status == "partial" and not book.partial_reason:
            store.finish_illustrating(user_id, child_id, book.id, partial_reason=FAILURE_REASON)


def render_missing_pages(
    *,
    user_id: str,
    book: IllustratedStorybook,
    book_store: StorybookRepository,
    gateway: LLMGateway,
    drawings_dir: Path | None,
    background_render: bool,
    render_page: PageRenderer,
    compose_style: Callable[[str], str],
    fail_on_empty: bool = True,
) -> IllustratedStorybook:
    errors: list[Exception] = []
    error_lock = Lock()

    def paint(idx: int) -> None:
        image_url = None
        page = book.pages[idx]
        if page.image_url is not None:
            return
        try:
            prompt = (
                f"{compose_style(book.art_style_en)} Main character (keep identical across every page): "
                f"{book.character_bible_en or book.protagonist}. Setting & atmosphere: {book.setting_en}. "
                f"Page {page.page_number} of {len(book.pages)} scene: "
                f"{page.scene_illustration_en or page.english_text}."
            )
            image_url, model = render_page(
                user_id=user_id,
                gateway=gateway,
                prompt=prompt,
                slot_offset=idx,
                filename_stem=f"{book.id}-p{page.page_number}",
                drawings_dir=drawings_dir,
            )
            if image_url is None and not fail_on_empty:
                return
            if image_url is None:
                raise DrawingCreationError("本页插画绘制失败或超时")
            _, obsolete = book_store.set_page_image(
                user_id,
                book.child_id,
                book.id,
                page.page_number,
                image_url,
                model=model,
                only_if_empty=True,
            )
            remove_owned_drawing_file(drawings_dir, obsolete, user_id=user_id)
        except Exception as exc:
            remove_owned_drawing_file(drawings_dir, image_url, user_id=user_id)
            with error_lock:
                errors.append(exc)
            logging.getLogger(__name__).warning(
                "Storybook page %s failed: %s", page.page_number, type(exc).__name__
            )

    try:
        with ThreadPoolExecutor(max_workers=4) as pool:
            list(pool.map(paint, range(len(book.pages))))
    finally:
        reason = (
            QUOTA_REASON
            if any(isinstance(e, QuotaExceededError) for e in errors)
            else FAILURE_REASON
        )
        updated = book_store.finish_illustrating(
            user_id, book.child_id, book.id, partial_reason=reason
        )
    if errors and not background_render:
        quota_error = next((e for e in errors if isinstance(e, QuotaExceededError)), None)
        if quota_error is not None:
            raise quota_error
        raise DrawingCreationError(FAILURE_REASON) from errors[0]
    return updated or book

"""Progressive missing-page rendering with page-1 character reference lock & recovery."""

from __future__ import annotations

import base64
import logging
import uuid
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Lock
from typing import Protocol

from early_learning.agents.storybook_script import DEFAULT_ART_STYLE_EN
from early_learning.artwork import (
    DrawingCreationError,
    remove_owned_drawing_file,
    resolve_user_drawing_path,
)
from qinzi_hub.domain.models import IllustratedStorybook
from qinzi_hub.gateway.image_studio import ImageRenderResult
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
        reference_image_bytes: bytes | None = None,
    ) -> tuple[str | None, str]: ...


SaveDrawingFn = Callable[..., tuple[Path, str]]


def read_reference_image_bytes(
    image_url: str | None,
    drawings_dir: Path | None,
    *,
    user_id: str,
) -> bytes | None:
    """Safely load page-1 bytes from owned storage or data URL for character-lock edits."""
    if not image_url:
        return None
    if image_url.startswith("data:image/") and "," in image_url:
        try:
            return base64.b64decode(image_url.split(",", 1)[1])
        except ValueError:
            return None
    if drawings_dir is None or not image_url.startswith("/api/drawings/"):
        return None
    filename = image_url.removeprefix("/api/drawings/").split("?", 1)[0].strip()
    try:
        path = resolve_user_drawing_path(drawings_dir, user_id=user_id, filename=filename)
    except (ValueError, OSError):
        return None
    if path is None:
        return None
    try:
        return path.read_bytes()
    except OSError:
        return None


def render_and_persist_page(
    *,
    user_id: str,
    gateway: LLMGateway,
    prompt: str,
    slot_offset: int,
    filename_stem: str,
    drawings_dir: Path | None,
    reference_image_bytes: bytes | None = None,
    save_file: SaveDrawingFn | None = None,
) -> tuple[str | None, str]:
    """Render one page; when reference bytes are supplied, try edit first with T2I fallback."""
    from early_learning.artwork import save_user_drawing_file

    persist_fn = save_file or save_user_drawing_file

    render_fn = getattr(gateway, "render_drawing", None)
    res: ImageRenderResult | None = None

    if callable(render_fn):
        if reference_image_bytes:
            edit_prompt = (
                f"{prompt} Preserve exact character face, outfit, colors, and proportions from "
                "the reference illustration while staging this new scene."
            )
            try:
                res = render_fn(
                    edit_prompt,
                    sketch_png_bytes=reference_image_bytes,
                    slot_offset=slot_offset,
                )
            except QuotaExceededError:
                raise
            except Exception as exc:
                logging.getLogger(__name__).warning(
                    "Storybook reference edit failed (%s); falling back to T2I",
                    type(exc).__name__,
                )
                res = None
        if res is None or (
            res.image_bytes is None
            and not any(
                tok in (res.error_detail or "").lower()
                for tok in ("401", "403", "429", "timeout", "超时", "限流", "额度", "鉴权", "认证")
            )
        ):
            res = render_fn(prompt, slot_offset=slot_offset)
    else:
        raw_url = gateway.generate_sticker_data_url(prompt)
        raw_bytes = (
            base64.b64decode(raw_url.split(",", 1)[1]) if raw_url and "," in raw_url else None
        )
        ext = "webp" if raw_url and "image/webp" in raw_url else "png"
        res = ImageRenderResult(image_bytes=raw_bytes, ext=ext, model_used="fallback")

    if res.image_bytes is None:
        return None, res.model_used

    if drawings_dir is not None:
        _, url = persist_fn(
            drawings_dir,
            user_id=user_id,
            filename=f"{filename_stem}.{res.ext}",
            content=res.image_bytes,
        )
        return url, res.model_used

    mime = "image/webp" if res.ext == "webp" else "image/png"
    b64 = base64.b64encode(res.image_bytes).decode("ascii")
    return f"data:{mime};base64,{b64}", res.model_used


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
    ref_bytes: bytes | None = (
        read_reference_image_bytes(book.pages[0].image_url, drawings_dir, user_id=user_id)
        if book.pages and book.pages[0].image_url
        else None
    )

    def paint(idx: int, use_ref: bytes | None) -> str | None:
        image_url = None
        page = book.pages[idx]
        if page.image_url is not None:
            return page.image_url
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
                filename_stem=f"{book.id}-p{page.page_number}-{uuid.uuid4().hex[:6]}",
                drawings_dir=drawings_dir,
                reference_image_bytes=use_ref if idx > 0 else None,
            )
            if image_url is None and not fail_on_empty:
                return None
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
            return image_url
        except Exception as exc:
            remove_owned_drawing_file(drawings_dir, image_url, user_id=user_id)
            with error_lock:
                errors.append(exc)
            logging.getLogger(__name__).warning(
                "Storybook page %s failed: %s", page.page_number, type(exc).__name__
            )
            return None

    try:
        # Render page 1 first so its character design locks subsequent pages via images.edit.
        if book.pages and book.pages[0].image_url is None:
            page1_url = paint(0, None)
            ref_bytes = read_reference_image_bytes(page1_url, drawings_dir, user_id=user_id)
        remaining = [idx for idx in range(1, len(book.pages)) if book.pages[idx].image_url is None]
        if remaining:
            with ThreadPoolExecutor(max_workers=4) as pool:
                list(pool.map(lambda i: paint(i, ref_bytes), remaining))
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

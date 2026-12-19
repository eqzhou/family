"""Single-page storybook repaint helper reusing page-1 character reference lock."""

from __future__ import annotations

import uuid
from pathlib import Path

from early_learning.agents.storybook_rendering import (
    SaveDrawingFn,
    compose_art_style,
    read_reference_image_bytes,
    render_and_persist_page,
)
from early_learning.artwork import DrawingCreationError, remove_owned_drawing_file
from qinzi_hub.domain.models import IllustratedStorybook
from qinzi_hub.gateway.llm_gateway import LLMGateway
from qinzi_hub.repository.storybook_store import StorybookRepository
from qinzi_hub.safety.quota import QuotaExceededError


def repaint_storybook_page(
    *,
    user_id: str,
    book_store: StorybookRepository,
    gateway: LLMGateway,
    child_id: str,
    book_id: str,
    page_number: int,
    drawings_dir: Path | None = None,
    instruction: str = "",
    save_file: SaveDrawingFn | None = None,
) -> IllustratedStorybook:
    """Re-render a single page using page-1 reference lock (with graceful T2I fallback)."""
    book = book_store.get_book(user_id, child_id, book_id)
    if book is None:
        raise KeyError(f"Unknown book_id: {book_id}")
    idx = page_number - 1
    if idx < 0 or idx >= len(book.pages):
        raise KeyError(f"Invalid page_number: {page_number}")

    target_page = book.pages[idx]
    character_desc = book.character_bible_en.strip() or f"adorable {book.protagonist}"
    setting_clause = (
        f" Setting & atmosphere: {book.setting_en.strip()}." if book.setting_en.strip() else ""
    )
    scene_desc = target_page.scene_illustration_en.strip() or target_page.english_text
    style_header = compose_art_style(book.art_style_en)
    prompt = (
        f"{style_header} Main character (keep identical across every page): {character_desc}."
        f"{setting_clause} Story scene for page {page_number}: {scene_desc}."
    )
    if instruction.strip():
        prompt += (
            f" Requested adjustment (subject to the art safety rules): {instruction.strip()}. "
            "Keep the same character identity; strictly no text, letters, captions or watermarks."
        )
    ref_url = book.pages[0].image_url if idx > 0 and book.pages else None
    ref_bytes = read_reference_image_bytes(ref_url, drawings_dir, user_id=user_id)
    try:
        img_url, model_used = render_and_persist_page(
            user_id=user_id,
            gateway=gateway,
            prompt=prompt,
            slot_offset=idx,
            filename_stem=f"{book.id}-p{page_number}-{uuid.uuid4().hex[:6]}",
            drawings_dir=drawings_dir,
            reference_image_bytes=ref_bytes,
            save_file=save_file,
        )
    except QuotaExceededError:
        raise
    except Exception as exc:
        raise DrawingCreationError("本页插画重绘失败或超时，请稍后再试一次") from exc
    if img_url is None:
        raise DrawingCreationError("本页插画重绘失败或超时，请稍后再试一次")

    try:
        updated, obsolete = book_store.set_page_image(
            user_id, child_id, book_id, page_number, img_url, model=model_used
        )
    except Exception:
        remove_owned_drawing_file(drawings_dir, img_url, user_id=user_id)
        raise
    remove_owned_drawing_file(drawings_dir, obsolete, user_id=user_id)
    return updated

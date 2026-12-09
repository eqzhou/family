"""Dynamic-length AI Illustrated Storybook engine with progressive 4-slot background art."""

from __future__ import annotations

import base64
import threading
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path

from early_learning.agents.storybook_script import (
    StoryScriptSchema,
    build_fallback_dynamic_script,
)
from early_learning.orchestrator.printable_and_stickers import (
    DrawingCreationError,
    remove_owned_drawing_file,
)
from qinzi_hub.domain.models import (
    ChildProfile,
    IllustratedStorybook,
    IllustratedStoryPage,
    LearningAttempt,
)
from qinzi_hub.gateway.image_studio import ImageRenderResult
from qinzi_hub.gateway.llm_gateway import LLMGateway
from qinzi_hub.repository.sqlite_repo import LearnerRepository
from qinzi_hub.repository.storybook_store import StorybookRepository

_STYLE_BIBLE = (
    "Award-winning children's picture book illustration, hand-painted watercolor and soft gouache "
    "with delicate colored-pencil outlines on warm cream cotton paper, gentle golden storybook lighting, "
    "consistent character design, expressive gentle faces, Beatrix Potter meets Ghibli warmth, "
    "strictly no text, no letters, no captions, no watermarks."
)


def _render_and_persist_page(
    *,
    gateway: LLMGateway,
    prompt: str,
    slot_offset: int,
    filename_stem: str,
    drawings_dir: Path | None,
) -> tuple[str | None, str]:
    render_fn = getattr(gateway, "render_drawing", None)
    if callable(render_fn):
        res: ImageRenderResult = render_fn(prompt, slot_offset=slot_offset)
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
        drawings_dir.mkdir(parents=True, exist_ok=True)
        filename = f"{filename_stem}.{res.ext}"
        (drawings_dir / filename).write_bytes(res.image_bytes)
        return f"/api/drawings/{filename}", res.model_used

    mime = "image/webp" if res.ext == "webp" else "image/png"
    b64 = base64.b64encode(res.image_bytes).decode("ascii")
    return f"data:{mime};base64,{b64}", res.model_used


def _render_pages_into_store(
    *,
    book: IllustratedStorybook,
    script: StoryScriptSchema,
    setting: str,
    book_store: StorybookRepository,
    gateway: LLMGateway,
    drawings_dir: Path | None,
) -> IllustratedStorybook:
    write_lock = threading.Lock()
    current_book = book

    def _paint_one(idx: int) -> bool:
        nonlocal current_book
        sp = script.pages[idx]
        full_prompt = (
            f"{_STYLE_BIBLE} Main character (keep identical across every page): "
            f"{script.character_bible_en}. Page {idx + 1} of {len(script.pages)} scene: "
            f"{sp.scene_illustration_en} ({setting})."
        )
        img_url, model_used = _render_and_persist_page(
            gateway=gateway,
            prompt=full_prompt,
            slot_offset=idx,
            filename_stem=f"{book.id}-p{idx + 1}",
            drawings_dir=drawings_dir,
        )
        if img_url is None:
            return False

        with write_lock:
            if book_store.get_book(book.child_id, book.id) is None:
                remove_owned_drawing_file(drawings_dir, img_url)
                return False
            updated_pages = list(current_book.pages)
            updated_pages[idx] = updated_pages[idx].model_copy(update={"image_url": img_url})
            current_book = current_book.model_copy(
                update={
                    "pages": updated_pages,
                    "model_used": model_used or current_book.model_used,
                }
            )
            book_store.save_book(current_book)
        return True

    with ThreadPoolExecutor(max_workers=4) as pool:
        outcomes = list(pool.map(_paint_one, range(len(script.pages))))

    final_status = "ready" if all(outcomes) else "partial"
    with write_lock:
        if book_store.get_book(book.child_id, book.id) is None:
            return current_book
        current_book = current_book.model_copy(update={"status": final_status})
        book_store.save_book(current_book)
    return current_book


def generate_illustrated_storybook(
    *,
    repo: LearnerRepository,
    book_store: StorybookRepository,
    gateway: LLMGateway,
    child: ChildProfile,
    protagonist: str,
    setting: str,
    theme: str,
    custom_idea: str = "",
    drawings_dir: Path | None = None,
    background_render: bool = True,
) -> IllustratedStorybook:
    """Author a complete story, dynamically split into 3-10 storyboard pages, and render art."""
    sys_prompt = (
        "You are an award-winning bilingual children's picture-book director for ages 3.5 to 6.\n"
        "Workflow:\n"
        "1. First write the complete, engaging short story in `full_story_outline_zh`.\n"
        "2. Do NOT force a fixed 4-page count! Inspect the story's actual length, plot beats, "
        "and visual scene transitions, then dynamically split it into the natural number of pages "
        "(anywhere from 3 to 10 pages; one distinct visual action/moment per page—cozy bedtime vignettes "
        "may naturally be 4-5 pages, adventure/problem-solving stories or detailed user plots should be "
        "6-9 pages so the story breathes without abrupt jumps).\n"
        "3. State your storyboard split rationale in `split_reason_zh` (1 short Chinese sentence, e.g. "
        "'按故事6个情节转场拆分为6页').\n"
        "4. Lock `character_bible_en` (species, colors, signature hat/scarf/ribbon) for visual consistency.\n"
        "5. Each page's `english_text`: 7 to 16 simple, musical, read-aloud English words."
    )
    usr_prompt = (
        f"Child age: {child.age_years}. Protagonist: {protagonist}. Setting: {setting}. "
        f"Theme: {theme}. Custom story or plot wish from parent/child: {custom_idea or 'none (create a full vivid arc)'}."
    )
    script = gateway.complete_structured(
        tier="reasoning",
        system_prompt=sys_prompt,
        user_prompt=usr_prompt,
        response_model=StoryScriptSchema,
    )
    if script is None or len(script.pages) < 3:
        script = build_fallback_dynamic_script(protagonist, setting, theme, custom_idea)

    book_id = f"book-{uuid.uuid4().hex[:8]}"
    initial_pages = [
        IllustratedStoryPage(
            page_number=idx + 1,
            english_text=sp.english_text.strip(),
            chinese_caption=sp.chinese_caption.strip(),
            highlight_words=[w.lower().strip() for w in sp.highlight_words],
            image_url=None,
        )
        for idx, sp in enumerate(script.pages)
    ]

    draft_book = IllustratedStorybook(
        id=book_id,
        child_id=child.id,
        title_en=script.title_en.strip(),
        title_zh=script.title_zh.strip(),
        protagonist=protagonist,
        theme=theme,
        status="illustrating",
        split_reason_zh=script.split_reason_zh.strip(),
        pages=initial_pages,
        created_at=datetime.now().isoformat(timespec="seconds"),
    )
    book_store.save_book(draft_book)
    repo.record_attempt(
        LearningAttempt(
            child_id=child.id,
            domain="english",
            skill_id="illustrated_storybook",
            correct=True,
            attempt_number=1,
        )
    )

    if not background_render:
        return _render_pages_into_store(
            book=draft_book,
            script=script,
            setting=setting,
            book_store=book_store,
            gateway=gateway,
            drawings_dir=drawings_dir,
        )

    worker = threading.Thread(
        target=_render_pages_into_store,
        kwargs={
            "book": draft_book,
            "script": script,
            "setting": setting,
            "book_store": book_store,
            "gateway": gateway,
            "drawings_dir": drawings_dir,
        },
        daemon=True,
    )
    worker.start()
    return draft_book


def repaint_storybook_page(
    *,
    book_store: StorybookRepository,
    gateway: LLMGateway,
    child_id: str,
    book_id: str,
    page_number: int,
    drawings_dir: Path | None = None,
) -> IllustratedStorybook:
    """Re-render a single missing or unsatisfactory page illustration inside an existing book."""
    book = book_store.get_book(child_id, book_id)
    if book is None:
        raise KeyError(f"Unknown book_id: {book_id}")
    idx = page_number - 1
    if idx < 0 or idx >= len(book.pages):
        raise KeyError(f"Invalid page_number: {page_number}")

    target_page = book.pages[idx]
    prompt = (
        f"{_STYLE_BIBLE} Main character: adorable {book.protagonist}. "
        f"Story scene for page {page_number}: {target_page.english_text}"
    )
    old_url = target_page.image_url
    img_url, _ = _render_and_persist_page(
        gateway=gateway,
        prompt=prompt,
        slot_offset=idx,
        filename_stem=f"{book.id}-p{page_number}-{uuid.uuid4().hex[:6]}",
        drawings_dir=drawings_dir,
    )
    if img_url is None:
        raise DrawingCreationError("本页插画重绘失败或超时，请稍后再试一次")

    updated_pages = list(book.pages)
    updated_pages[idx] = target_page.model_copy(update={"image_url": img_url})
    all_ready = all(p.image_url for p in updated_pages)
    updated_book = book.model_copy(
        update={"pages": updated_pages, "status": "ready" if all_ready else "partial"}
    )
    book_store.save_book(updated_book)
    if old_url and old_url != img_url:
        remove_owned_drawing_file(drawings_dir, old_url)
    return updated_book

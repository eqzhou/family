"""Dynamic-length AI Illustrated Storybook engine with progressive 4-slot background art."""

from __future__ import annotations

import base64
import logging
import threading
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path

from early_learning.agents.nuwa_retelling import requests_nuwa_retelling
from early_learning.agents.storybook_script import (
    DEFAULT_ART_STYLE_EN,
    StoryScriptSchema,
    build_fallback_dynamic_script,
    build_storybook_prompts,
    is_terse_story_script,
)
from early_learning.artwork import (
    DrawingCreationError,
    remove_owned_drawing_file,
    save_user_drawing_file,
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
from qinzi_hub.safety.quota import QuotaExceededError

_ART_SAFETY_RULES = (
    "Award-winning children's picture book full-bleed illustration, expressive storytelling "
    "composition, rich lighting, consistent character design across every page, "
    "strictly no text, no letters, no Chinese characters, no captions, no watermarks."
)


def _compose_art_style(art_style_en: str) -> str:
    chosen = art_style_en.strip() or DEFAULT_ART_STYLE_EN
    return f"{_ART_SAFETY_RULES} Art direction: {chosen}."


def _render_and_persist_page(
    *,
    user_id: str,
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
        _, url = save_user_drawing_file(
            drawings_dir,
            user_id=user_id,
            filename=f"{filename_stem}.{res.ext}",
            content=res.image_bytes,
        )
        return url, res.model_used

    mime = "image/webp" if res.ext == "webp" else "image/png"
    b64 = base64.b64encode(res.image_bytes).decode("ascii")
    return f"data:{mime};base64,{b64}", res.model_used


def _render_pages_into_store(
    *,
    user_id: str,
    book: IllustratedStorybook,
    script: StoryScriptSchema,
    background_render: bool = True,
    setting: str,
    book_store: StorybookRepository,
    gateway: LLMGateway,
    drawings_dir: Path | None,
) -> IllustratedStorybook:
    def _paint_one(idx: int) -> None:
        img_url = None
        try:
            sp = script.pages[idx]
            resolved_setting = script.setting_en.strip() or setting.strip()
            setting_suffix = (
                f" Setting & atmosphere: {resolved_setting}." if resolved_setting else ""
            )
            style_header = _compose_art_style(script.art_style_en or book.art_style_en)
            full_prompt = (
                f"{style_header} Main character (keep identical across every page): "
                f"{script.character_bible_en}.{setting_suffix} Page {idx + 1} of {len(script.pages)} "
                f"scene: {sp.scene_illustration_en}."
            )
            img_url, model_used = _render_and_persist_page(
                user_id=user_id,
                gateway=gateway,
                prompt=full_prompt,
                slot_offset=idx,
                filename_stem=f"{book.id}-p{idx + 1}",
                drawings_dir=drawings_dir,
            )
            if img_url:
                _, obsolete = book_store.set_page_image(
                    user_id,
                    book.child_id,
                    book.id,
                    idx + 1,
                    img_url,
                    model=model_used,
                    only_if_empty=True,
                )
        except QuotaExceededError:
            if not background_render:
                raise
            logging.getLogger(__name__).info("Storybook stopped at user quota")
            return
        except Exception:
            logging.getLogger(__name__).exception("Storybook page rendering failed")
            remove_owned_drawing_file(drawings_dir, img_url, user_id=user_id)
            return
        if img_url:
            remove_owned_drawing_file(drawings_dir, obsolete, user_id=user_id)

    try:
        with ThreadPoolExecutor(max_workers=4) as pool:
            list(pool.map(_paint_one, range(len(script.pages))))
    finally:
        updated = book_store.finish_illustrating(user_id, book.child_id, book.id)
    return updated or book


def generate_illustrated_storybook(
    *,
    user_id: str,
    repo: LearnerRepository,
    book_store: StorybookRepository,
    gateway: LLMGateway,
    child: ChildProfile,
    protagonist: str = "",
    setting: str = "",
    theme: str = "",
    custom_idea: str = "",
    drawings_dir: Path | None = None,
    background_render: bool = True,
) -> IllustratedStorybook:
    """Author a complete story (from one sentence and/or optional template) and render art."""
    clean_hero = protagonist.strip()
    clean_setting = setting.strip()
    clean_theme = theme.strip()
    clean_idea = custom_idea.strip()
    if not (clean_hero or clean_setting or clean_theme or clean_idea):
        raise ValueError("请至少输入一句故事想法，或选择一个绘本模板")

    sys_prompt, usr_prompt = build_storybook_prompts(
        age_years=child.age_years,
        protagonist=clean_hero,
        setting=clean_setting,
        theme=clean_theme,
        custom_idea=clean_idea,
    )
    script = gateway.complete_structured(
        tier="reasoning",
        system_prompt=sys_prompt,
        user_prompt=usr_prompt,
        response_model=StoryScriptSchema,
    )
    default_nuwa = not (clean_hero or clean_setting or clean_theme) and requests_nuwa_retelling(
        clean_idea
    )

    def needs_revision(draft: StoryScriptSchema) -> bool:
        if default_nuwa and any(
            "共工" in p.chinese_caption
            or "不周山" in p.chinese_caption
            or "gonggong" in p.english_text.lower()
            or "buzhou" in p.english_text.lower()
            for p in draft.pages
        ):
            return True
        return is_terse_story_script(draft)

    if script is not None and needs_revision(script):
        script = gateway.complete_structured(
            tier="reasoning",
            system_prompt=sys_prompt,
            user_prompt=(
                f"{usr_prompt}\nRevise the draft below. Follow the requested source version. "
                "Give each page 35–85 Chinese characters and 10–22 English words.\n"
                + script.model_dump_json()
            ),
            response_model=StoryScriptSchema,
        )
        if script is None or needs_revision(script):
            if not default_nuwa:
                raise DrawingCreationError("这次故事稿未达到绘本要求，请再试一次。")
            script = None

    if script is None:
        script = build_fallback_dynamic_script(clean_hero, clean_setting, clean_theme, clean_idea)
        script.split_reason_zh = f"本地故事模板 · {script.split_reason_zh}"

    resolved_setting = script.setting_en.strip() or clean_setting
    resolved_art_style = script.art_style_en.strip() or DEFAULT_ART_STYLE_EN
    resolved_hero = (
        script.protagonist_summary_zh.strip()[:20]
        or clean_hero
        or script.character_bible_en.strip()[:40]
        or "故事小主角"
    )
    resolved_theme = script.theme_summary_zh.strip()[:20] or clean_theme or "一句话原创"

    book_id = f"book-{uuid.uuid4().hex[:8]}"
    initial_pages = [
        IllustratedStoryPage(
            page_number=idx + 1,
            english_text=sp.english_text.strip(),
            chinese_caption=sp.chinese_caption.strip(),
            highlight_words=[w.lower().strip() for w in sp.highlight_words],
            scene_illustration_en=sp.scene_illustration_en.strip(),
            image_url=None,
        )
        for idx, sp in enumerate(script.pages)
    ]

    draft_book = IllustratedStorybook(
        id=book_id,
        child_id=child.id,
        title_en=script.title_en.strip(),
        title_zh=script.title_zh.strip(),
        protagonist=resolved_hero,
        theme=resolved_theme,
        status="illustrating",
        split_reason_zh=script.split_reason_zh.strip(),
        character_bible_en=script.character_bible_en.strip(),
        setting_en=resolved_setting,
        art_style_en=resolved_art_style,
        story_idea_zh=clean_idea,
        pages=initial_pages,
        created_at=datetime.now().isoformat(timespec="seconds"),
    )
    book_store.save_book(user_id, draft_book)
    repo.record_attempt(
        user_id,
        LearningAttempt(
            child_id=child.id,
            domain="english",
            skill_id="illustrated_storybook",
            correct=True,
            attempt_number=1,
        ),
    )

    if not background_render:
        return _render_pages_into_store(
            user_id=user_id,
            background_render=False,
            book=draft_book,
            script=script,
            setting=resolved_setting,
            book_store=book_store,
            gateway=gateway,
            drawings_dir=drawings_dir,
        )

    worker = threading.Thread(
        target=_render_pages_into_store,
        kwargs={
            "user_id": user_id,
            "book": draft_book,
            "script": script,
            "setting": resolved_setting,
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
    user_id: str,
    book_store: StorybookRepository,
    gateway: LLMGateway,
    child_id: str,
    book_id: str,
    page_number: int,
    drawings_dir: Path | None = None,
) -> IllustratedStorybook:
    """Re-render a single missing or unsatisfactory page illustration inside an existing book."""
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
    style_header = _compose_art_style(book.art_style_en)
    prompt = (
        f"{style_header} Main character (keep identical across every page): {character_desc}."
        f"{setting_clause} Story scene for page {page_number}: {scene_desc}."
    )
    img_url, model_used = _render_and_persist_page(
        user_id=user_id,
        gateway=gateway,
        prompt=prompt,
        slot_offset=idx,
        filename_stem=f"{book.id}-p{page_number}-{uuid.uuid4().hex[:6]}",
        drawings_dir=drawings_dir,
    )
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

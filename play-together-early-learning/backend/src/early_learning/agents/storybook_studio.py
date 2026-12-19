"""Dynamic-length AI Illustrated Storybook engine with character-reference lock & sequels."""

from __future__ import annotations

import threading
import uuid
from pathlib import Path

from early_learning.agents.nuwa_retelling import requests_nuwa_retelling
from early_learning.agents.storybook_edit import build_sequel_context
from early_learning.agents.storybook_rendering import (
    FAILURE_REASON,
    render_and_persist_page,
    render_missing_pages,
)
from early_learning.agents.storybook_rendering import (
    compose_art_style as _compose_art_style,
)
from early_learning.agents.storybook_repaint import (
    repaint_storybook_page as _repaint_storybook_page,
)
from early_learning.agents.storybook_script import (
    DEFAULT_ART_STYLE_EN,
    StoryScriptSchema,
    build_fallback_dynamic_script,
    build_storybook_prompts,
    is_terse_story_script,
    resolve_storybook_art_style,
)
from early_learning.artwork import DrawingCreationError, save_user_drawing_file
from qinzi_hub.domain.models import (
    ChildProfile,
    IllustratedStorybook,
    IllustratedStoryPage,
    LearningAttempt,
)
from qinzi_hub.gateway.llm_gateway import LLMGateway
from qinzi_hub.repository.sqlite_repo import LearnerRepository
from qinzi_hub.repository.storybook_store import StorybookRepository
from qinzi_hub.time_utils import app_now


def _save_page(
    *, user_id: str, gateway: LLMGateway, prompt: str, slot_offset: int,
    filename_stem: str, drawings_dir: Path | None, reference_image_bytes: bytes | None = None,
) -> tuple[str | None, str]:
    return render_and_persist_page(
        user_id=user_id, gateway=gateway, prompt=prompt, slot_offset=slot_offset,
        filename_stem=filename_stem, drawings_dir=drawings_dir,
        reference_image_bytes=reference_image_bytes, save_file=save_user_drawing_file,
    )


def repaint_storybook_page(
    *, user_id: str, book_store: StorybookRepository, gateway: LLMGateway, child_id: str,
    book_id: str, page_number: int, drawings_dir: Path | None = None, instruction: str = "",
) -> IllustratedStorybook:
    return _repaint_storybook_page(
        user_id=user_id, book_store=book_store, gateway=gateway, child_id=child_id,
        book_id=book_id, page_number=page_number, drawings_dir=drawings_dir,
        instruction=instruction, save_file=save_user_drawing_file,
    )


def _render_pages_into_store(
    *, user_id: str, book: IllustratedStorybook, script: StoryScriptSchema,
    background_render: bool = True, setting: str, book_store: StorybookRepository,
    gateway: LLMGateway, drawings_dir: Path | None,
) -> IllustratedStorybook:
    _ = (script, setting)
    return render_missing_pages(
        user_id=user_id, book=book, book_store=book_store, gateway=gateway,
        drawings_dir=drawings_dir, background_render=background_render,
        render_page=_save_page, compose_style=_compose_art_style, fail_on_empty=False,
    )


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
    art_style_key: str = "watercolor",
    page_count: int | None = None,
    include_child_profile: bool = False,
    sequel_context: str = "",
    sequel_of_id: str = "",
    episode_number: int = 1,
    locked_character_bible: str = "",
    locked_setting: str = "",
    locked_art_style: str = "",
    drawings_dir: Path | None = None,
    background_render: bool = True,
) -> IllustratedStorybook:
    """Author a complete story (from one sentence and/or optional template) and render art."""
    clean_hero = protagonist.strip()
    clean_setting = setting.strip()
    clean_theme = theme.strip()
    clean_idea = custom_idea.strip()
    if not (clean_hero or clean_setting or clean_theme or clean_idea or sequel_context):
        raise ValueError("请至少输入一句故事想法，或选择一个绘本模板")

    sys_prompt, usr_prompt = build_storybook_prompts(
        age_years=child.age_years,
        protagonist=clean_hero,
        setting=clean_setting,
        theme=clean_theme,
        custom_idea=clean_idea,
        art_style_key=art_style_key,
        page_count=page_count,
        child_name=child.display_name if include_child_profile else "",
        child_interests=child.interests if include_child_profile else None,
        sequel_context=sequel_context,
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
        if episode_number > 1 and f"第 {episode_number} 集" not in script.title_zh:
            script.title_zh = f"{script.title_zh}（第 {episode_number} 集）"
            script.title_en = f"{script.title_en} · Part {episode_number}"

    resolved_setting = locked_setting or script.setting_en.strip() or clean_setting
    style_fallback = (
        resolve_storybook_art_style(art_style_key)
        if art_style_key and art_style_key != "watercolor"
        else DEFAULT_ART_STYLE_EN
    )
    resolved_art_style = (
        locked_art_style
        or (style_fallback if art_style_key != "watercolor" else "")
        or script.art_style_en.strip()
        or DEFAULT_ART_STYLE_EN
    )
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
            parent_prompt_zh=(
                sp.parent_prompt_zh.strip()
                or "看看画面里的小主角，你觉得他现在心里在想什么呀？"
            ),
            image_url=None,
        )
        for idx, sp in enumerate(script.pages)
    ]
    review_qs = [q.strip() for q in script.review_questions if q.strip()][:2]
    if not review_qs:
        review_qs = [
            f"这个故事里，你最喜欢{resolved_hero}做了哪件事？",
            "如果下一次换成你一起去探险，你想带上什么宝贝？",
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
        character_bible_en=locked_character_bible or script.character_bible_en.strip(),
        setting_en=resolved_setting,
        art_style_en=resolved_art_style,
        art_style_key=art_style_key or "watercolor",
        story_idea_zh=clean_idea,
        review_questions=review_qs,
        sequel_of_id=sequel_of_id,
        episode_number=episode_number,
        pages=initial_pages,
        created_at=app_now().isoformat(timespec="seconds"),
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
    try:
        worker.start()
    except RuntimeError:
        book_store.finish_illustrating(
            user_id, draft_book.child_id, draft_book.id, partial_reason=FAILURE_REASON
        )
        raise
    return draft_book


def generate_storybook_sequel(
    *,
    user_id: str,
    repo: LearnerRepository,
    book_store: StorybookRepository,
    gateway: LLMGateway,
    parent_book: IllustratedStorybook,
    custom_idea: str = "",
    drawings_dir: Path | None = None,
    background_render: bool = True,
) -> IllustratedStorybook:
    """Create Episode N+1 reusing the parent book's character bible, setting, and art style."""
    child = repo.get_child(user_id, parent_book.child_id)
    sequel_ctx, next_ep = build_sequel_context(parent_book)
    idea = custom_idea.strip() or f"延续《{parent_book.title_zh}》开启温暖有趣的新冒险"
    return generate_illustrated_storybook(
        user_id=user_id,
        repo=repo,
        book_store=book_store,
        gateway=gateway,
        child=child,
        protagonist=parent_book.protagonist,
        setting=parent_book.setting_en,
        theme=parent_book.theme,
        custom_idea=idea,
        art_style_key=parent_book.art_style_key or "watercolor",
        sequel_context=sequel_ctx,
        sequel_of_id=parent_book.id,
        episode_number=next_ep,
        locked_character_bible=parent_book.character_bible_en,
        locked_setting=parent_book.setting_en,
        locked_art_style=parent_book.art_style_en,
        drawings_dir=drawings_dir,
        background_render=background_render,
    )


def fill_storybook_images(
    *,
    user_id: str,
    book: IllustratedStorybook,
    book_store: StorybookRepository,
    gateway: LLMGateway,
    drawings_dir: Path,
    background_render: bool,
) -> IllustratedStorybook:
    def render() -> IllustratedStorybook:
        return render_missing_pages(
            user_id=user_id,
            book=book,
            book_store=book_store,
            gateway=gateway,
            drawings_dir=drawings_dir,
            background_render=background_render,
            render_page=_save_page,
            compose_style=_compose_art_style,
        )

    if not background_render:
        return render()
    worker = threading.Thread(target=render, daemon=True)
    try:
        worker.start()
    except RuntimeError:
        book_store.finish_illustrating(
            user_id, book.child_id, book.id, partial_reason=FAILURE_REASON
        )
        raise
    return book

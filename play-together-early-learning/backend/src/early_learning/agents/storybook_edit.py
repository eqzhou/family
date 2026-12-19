"""Storybook editing, page reordering, add/delete, and sequel continuity helpers."""

from __future__ import annotations

from pydantic import BaseModel, Field
from qinzi_hub.domain.models import IllustratedStorybook, IllustratedStoryPage


class StorybookPagePatch(BaseModel):
    page_number: int = Field(ge=1)
    english_text: str | None = Field(default=None, max_length=600)
    chinese_caption: str | None = Field(default=None, max_length=600)
    highlight_words: list[str] | None = Field(default=None, max_length=6)
    parent_prompt_zh: str | None = Field(default=None, max_length=200)
    scene_illustration_en: str | None = Field(default=None, max_length=600)


class NewStorybookPage(BaseModel):
    english_text: str = Field(min_length=1, max_length=600)
    chinese_caption: str = Field(min_length=1, max_length=600)
    highlight_words: list[str] = Field(default_factory=list, max_length=6)
    parent_prompt_zh: str = Field(default="", max_length=200)
    scene_illustration_en: str = Field(default="", max_length=600)


class StorybookPatchReq(BaseModel):
    title_zh: str | None = Field(default=None, min_length=1, max_length=80)
    title_en: str | None = Field(default=None, min_length=1, max_length=120)
    is_favorite: bool | None = None
    is_read: bool | None = None
    pages: list[StorybookPagePatch] | None = None
    page_order: list[int] | None = Field(default=None, max_length=16)
    delete_page_numbers: list[int] | None = Field(default=None, max_length=10)
    add_page: NewStorybookPage | None = None


def apply_storybook_patch(
    book: IllustratedStorybook,
    patch: StorybookPatchReq,
) -> tuple[IllustratedStorybook, list[str]]:
    """Apply validated edits to a storybook and return ``(updated_book, removed_image_urls)``."""
    updated = book.model_copy(deep=True)
    if patch.title_zh is not None:
        cleaned_zh = patch.title_zh.strip()
        if not cleaned_zh:
            raise ValueError("中文书名不能为空")
        updated.title_zh = cleaned_zh
    if patch.title_en is not None:
        cleaned_en = patch.title_en.strip()
        if not cleaned_en:
            raise ValueError("英文书名不能为空")
        updated.title_en = cleaned_en
    if patch.is_favorite is not None:
        updated.is_favorite = patch.is_favorite
    if patch.is_read is not None:
        updated.is_read = patch.is_read

    if patch.pages:
        by_num = {pg.page_number: pg for pg in updated.pages}
        for item in patch.pages:
            target = by_num.get(item.page_number)
            if target is None:
                continue
            if item.english_text is not None:
                clean_en = item.english_text.strip()
                if not clean_en:
                    raise ValueError("英文正文不能为空")
                target.english_text = clean_en
            if item.chinese_caption is not None:
                clean_zh = item.chinese_caption.strip()
                if not clean_zh:
                    raise ValueError("中文说明不能为空")
                target.chinese_caption = clean_zh
            if item.highlight_words is not None:
                target.highlight_words = [w.strip().lower() for w in item.highlight_words if w.strip()][:5]
            if item.parent_prompt_zh is not None:
                target.parent_prompt_zh = item.parent_prompt_zh.strip()
            if item.scene_illustration_en is not None:
                target.scene_illustration_en = item.scene_illustration_en.strip()

    removed_urls: list[str] = []
    if patch.delete_page_numbers:
        to_delete = set(patch.delete_page_numbers)
        kept = [pg for pg in updated.pages if pg.page_number not in to_delete]
        if not kept:
            raise ValueError("绘本至少需要保留 1 页")
        for pg in updated.pages:
            if pg.page_number in to_delete and pg.image_url:
                removed_urls.append(pg.image_url)
        updated.pages = kept

    if patch.page_order:
        by_num = {pg.page_number: pg for pg in updated.pages}
        ordered: list[IllustratedStoryPage] = []
        seen: set[int] = set()
        for num in patch.page_order:
            if num in by_num and num not in seen:
                ordered.append(by_num[num])
                seen.add(num)
        for pg in updated.pages:
            if pg.page_number not in seen:
                ordered.append(pg)
        updated.pages = ordered

    if patch.add_page is not None:
        if len(updated.pages) >= 12:
            raise ValueError("单本绘本最多支持 12 页")
        ap = patch.add_page
        clean_ap_en = ap.english_text.strip()
        clean_ap_zh = ap.chinese_caption.strip()
        if not clean_ap_en or not clean_ap_zh:
            raise ValueError("新增画页的中英文内容均不能为空")
        updated.pages.append(
            IllustratedStoryPage(
                page_number=len(updated.pages) + 1,
                english_text=clean_ap_en,
                chinese_caption=clean_ap_zh,
                highlight_words=[w.strip().lower() for w in ap.highlight_words if w.strip()][:5],
                parent_prompt_zh=ap.parent_prompt_zh.strip(),
                scene_illustration_en=ap.scene_illustration_en.strip(),
                image_url=None,
            )
        )

    for idx, pg in enumerate(updated.pages):
        pg.page_number = idx + 1

    if all(pg.image_url for pg in updated.pages):
        updated.status = "ready"
        updated.partial_reason = ""
    elif updated.status == "ready":
        updated.status = "partial"
        updated.partial_reason = "新增页面待补画，可点击「一键补画全部缺页」完成"

    return updated, removed_urls


def build_sequel_context(parent_book: IllustratedStorybook) -> tuple[str, int]:
    """Compose a concise prior-episode summary + next episode number for sequel generation."""
    next_ep = max(1, parent_book.episode_number) + 1
    first_caption = parent_book.pages[0].chinese_caption if parent_book.pages else ""
    last_caption = parent_book.pages[-1].chinese_caption if parent_book.pages else ""
    summary = (
        f"Sequel Episode {next_ep} continuing directly from 《{parent_book.title_zh}》 "
        f"({parent_book.title_en}). Prior character design MUST stay identical: "
        f"{parent_book.character_bible_en or parent_book.protagonist}. "
        f"Prior setting: {parent_book.setting_en}. "
        f"Prior plot start: {first_caption[:90]} Prior ending: {last_caption[:90]}"
    )
    return summary, next_ep

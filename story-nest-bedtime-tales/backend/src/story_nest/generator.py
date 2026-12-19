"""Low-arousal serialized bedtime story generator and sleep playlist builder."""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from pathlib import Path

from pydantic import BaseModel, Field
from qinzi_hub.domain.models import ChildProfile, IllustratedStorybook, IllustratedStoryPage
from qinzi_hub.gateway.llm_gateway import LLMGateway
from qinzi_hub.repository.bedtime_memory_store import BedtimeMemoryStore, BedtimePreferences
from qinzi_hub.repository.storybook_store import StorybookRepository
from qinzi_hub.time_utils import app_now

from story_nest.domain import (
    BEDTIME_SERIES,
    BEDTIME_SERIES_BY_ID,
    BEDTIME_SOOTHE_BY_ID,
    BEDTIME_SOOTHE_THEMES,
    BedtimeLanguageMode,
    BedtimeMood,
    BedtimePlaylistItem,
    BedtimePlaylistResponse,
)
from story_nest.memory_helpers import (
    book_matches_bedtime_key,
    build_offline_bedtime_tale,
    extract_recent_series_memory,
    format_next_series_memory,
    render_bedtime_starry_cover,
    resolve_bedtime_soothe,
)


class _BedtimePageSchema(BaseModel):
    english_text: str = Field(min_length=4, max_length=140)
    chinese_caption: str = Field(min_length=6, max_length=160)
    highlight_words: list[str] = Field(default_factory=list, max_length=3)


class _BedtimeTaleSchema(BaseModel):
    title_zh: str = Field(min_length=2, max_length=32)
    title_en: str = Field(min_length=3, max_length=60)
    pages: list[_BedtimePageSchema] = Field(min_length=5, max_length=5)


def generate_bedtime_tale(
    *,
    user_id: str,
    child: ChildProfile,
    book_store: StorybookRepository,
    gateway: LLMGateway,
    series_id: str = "moon_bunny",
    child_day_memory: str = "",
    mood: BedtimeMood = "calm",
    language_mode: BedtimeLanguageMode = "bilingual",
    soothe_theme: str = "",
    freeform_idea: str = "",
    generate_cover: bool = False,
    memory_store: BedtimeMemoryStore | None = None,
    drawings_dir: Path | None = None,
) -> IllustratedStorybook:
    """Create and persist a soothing 5-page bedtime episode with 2-sentence series continuity."""
    series = BEDTIME_SERIES_BY_ID.get(series_id, BEDTIME_SERIES[0])
    soothe = resolve_bedtime_soothe(soothe_theme, series_id)
    effective_key = series_id if series_id in BEDTIME_SOOTHE_BY_ID else series.id

    existing_books = book_store.list_books(user_id, child.id)
    persisted_mem = ""
    if memory_store is not None:
        persisted_mem = memory_store.get_preferences(user_id, child.id).series_memory.get(
            effective_key, ""
        )
    continuity_summary = extract_recent_series_memory(
        existing_books, effective_key, series.protagonist_zh, persisted_memory=persisted_mem
    )
    episode_num = (
        sum(
            1
            for b in existing_books
            if book_matches_bedtime_key(b, effective_key, series.protagonist_zh)
        )
        + 1
    )
    clean_memory = " ".join(child_day_memory.strip().split())[:120]
    clean_freeform = " ".join(freeform_idea.strip().split())[:160]
    lang_guidance = {
        "zh": "语言偏好：纯中文哄睡模式，请把主要温柔叙事与画面细节放在 chinese_caption，english_text 保留极简 4–8 词晚安短句备用。",
        "en": "语言偏好：纯英文晚安模式，请让 english_text 富有轻柔押韵感与韵律（8–14 词、纯英文），chinese_caption 仅作家长简短译文提示。",
        "bilingual": "语言偏好：双语轻读模式，请让 english_text 与 chinese_caption 语义温暖呼应，节奏舒缓。",
    }[language_mode]

    sys_prompt = (
        "你是儿童睡前哄睡故事作家，面向 3.5–7 岁孩子写 5 页温柔、低刺激、帮助入睡的双语晚安故事。"
        "严格要求：1) 绝对禁止恐怖、争吵、坏人、惊险追逐或高兴奋冲突；"
        "2) 节奏从第 1 页到第 5 页逐步放慢，第 3 页融入轻柔呼吸感，第 5 页以温柔道晚安收尾；"
        "3) 每页 english_text 用 6–14 个温柔简单的英文词（纯英文、绝不混中文），"
        f"chinese_caption 用 25–55 字温暖有画面感的简体中文朗读句。4) {lang_guidance}"
    )
    soothe_note = (
        f"安抚主题「{soothe.label_zh}」：{soothe.guidance_zh}" if soothe is not None else ""
    )
    freeform_note = f"自由晚安想法：{clean_freeform}。" if clean_freeform else ""
    memory_note = f"自然融入孩子今天的温馨记忆：{clean_memory}。" if clean_memory else ""
    interests_note = f"孩子平时喜欢：{', '.join(child.interests[:3])}。" if child.interests else ""
    usr_prompt = (
        f"系列主角：{series.protagonist_zh}（{series.protagonist_en}），场景：{series.setting_zh}，"
        f"氛围：{mood}，语言模式：{language_mode}，这是该系列的第 {episode_num} 晚。"
        f"{continuity_summary}{soothe_note}{freeform_note}{memory_note}{interests_note}"
        "请返回刚好 5 页的晚安故事 JSON。"
    )

    llm_res = gateway.complete_structured(
        tier="fast",
        system_prompt=sys_prompt,
        user_prompt=usr_prompt,
        response_model=_BedtimeTaleSchema,
    )

    if llm_res is not None and len(llm_res.pages) == 5:
        title_zh = llm_res.title_zh.strip()
        title_en = llm_res.title_en.strip()
        pages = [
            IllustratedStoryPage(
                page_number=idx + 1,
                english_text=p.english_text.strip(),
                chinese_caption=p.chinese_caption.strip(),
                highlight_words=[w.strip().lower() for w in p.highlight_words if w.strip()][:3],
            )
            for idx, p in enumerate(llm_res.pages)
        ]
        model_used = "bedtime-llm"
    else:
        title_zh, title_en, pages = build_offline_bedtime_tale(
            child=child,
            series=series,
            day_memory=clean_memory,
            episode_num=episode_num,
            soothe_theme=soothe,
            freeform_idea=clean_freeform,
        )
        model_used = "bedtime-offline"

    book_id = f"bed-{uuid.uuid4().hex[:8]}"
    if generate_cover and pages:
        cover_url = render_bedtime_starry_cover(
            gateway=gateway,
            user_id=user_id,
            book_id=book_id,
            series=series,
            title_en=title_en,
            drawings_dir=drawings_dir,
        )
        if cover_url:
            pages[0].image_url = cover_url

    theme_tag = f"bedtime:{effective_key}:{mood}"
    if soothe is not None and soothe.id != effective_key:
        theme_tag = f"{theme_tag}:{soothe.id}"

    book = IllustratedStorybook(
        id=book_id,
        child_id=child.id,
        title_en=title_en,
        title_zh=title_zh,
        protagonist=f"{series.protagonist_zh} ({series.protagonist_en})",
        theme=theme_tag,
        status="ready",
        setting_en=series.setting_en,
        story_idea_zh=clean_freeform or clean_memory or series.tagline_zh,
        episode_number=episode_num,
        pages=pages,
        model_used=model_used,
        created_at=app_now().isoformat(timespec="seconds"),
    )
    book_store.save_book(user_id, book)
    if memory_store is not None:
        summary = format_next_series_memory(
            title_zh,
            clean_memory or clean_freeform,
            pages[-1].chinese_caption if pages else "",
        )
        memory_store.record_series_memory(user_id, child.id, effective_key, summary)
    return book


def _series_badge_for(book: IllustratedStorybook) -> str:
    if book.theme.startswith("bedtime:"):
        parts = book.theme.split(":")
        key = parts[1] if len(parts) > 1 else ""
        series = BEDTIME_SERIES_BY_ID.get(key)
        if series is not None:
            return f"晚安连载 · {series.title_zh}"
        soothe = BEDTIME_SOOTHE_BY_ID.get(key)
        if soothe is not None:
            return f"情绪安抚 · {soothe.label_zh}"
        return "故事窝晚安番"
    return "家庭绘本馆"


def build_bedtime_playlist(
    *,
    child: ChildProfile,
    books: Sequence[IllustratedStorybook],
    preferences: BedtimePreferences | None = None,
) -> BedtimePlaylistResponse:
    """Wrap saved storybooks into a soothing continuous bedtime playlist."""
    bedtime_books = sorted(
        (b for b in books if b.theme.startswith("bedtime:")),
        key=lambda b: b.created_at,
        reverse=True,
    )
    other_books = sorted(
        (b for b in books if not b.theme.startswith("bedtime:")),
        key=lambda b: b.created_at,
        reverse=True,
    )
    items = [
        BedtimePlaylistItem(
            book=book,
            page_count=len(book.pages),
            estimated_seconds=max(45, len(book.pages) * 28),
            series_badge_zh=_series_badge_for(book),
            wind_down_intro_zh=f"调暗灯光，盖好小被子，今晚我们来听《{book.title_zh}》。",
            goodnight_outro_zh=f"《{book.title_zh}》讲完啦，{child.display_name}晚安，做个甜甜的梦。",
        )
        for book in (*bedtime_books, *other_books)
    ]
    prefs = preferences or BedtimePreferences(child_id=child.id)
    return BedtimePlaylistResponse(
        child_id=child.id,
        child_name=child.display_name,
        night_greeting_zh=f"月亮升起来啦，{child.display_name}挑一个软绵绵的晚安故事，闭上眼睛慢慢听吧。",
        recommended_sleep_minutes=15 if child.age_years <= 4.5 else 20,
        ambient_lullaby_hint_zh="建议开启柔暗熄屏模式 + 15 分钟定时关闭，让眼睛和耳朵一起放松入睡。",
        series_catalog=list(BEDTIME_SERIES),
        soothe_themes=list(BEDTIME_SOOTHE_THEMES),
        parent_voice_media_id=prefs.parent_voice_media_id,
        parent_voice_url=prefs.parent_voice_url,
        play_parent_voice_mode=prefs.play_parent_voice_mode,
        items=items,
    )

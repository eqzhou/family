"""Low-arousal serialized bedtime story generator and sleep playlist builder."""

from __future__ import annotations

import uuid
from collections.abc import Sequence

from pydantic import BaseModel, Field
from qinzi_hub.domain.models import ChildProfile, IllustratedStorybook, IllustratedStoryPage
from qinzi_hub.gateway.llm_gateway import LLMGateway
from qinzi_hub.repository.storybook_store import StorybookRepository
from qinzi_hub.time_utils import app_now

from story_nest.domain import (
    BEDTIME_SERIES,
    BEDTIME_SERIES_BY_ID,
    BedtimeMood,
    BedtimePlaylistItem,
    BedtimePlaylistResponse,
    BedtimeSeries,
)


class _BedtimePageSchema(BaseModel):
    english_text: str = Field(min_length=4, max_length=140)
    chinese_caption: str = Field(min_length=6, max_length=160)
    highlight_words: list[str] = Field(default_factory=list, max_length=3)


class _BedtimeTaleSchema(BaseModel):
    title_zh: str = Field(min_length=2, max_length=32)
    title_en: str = Field(min_length=3, max_length=60)
    pages: list[_BedtimePageSchema] = Field(min_length=5, max_length=5)


def _find_previous_episode_title(
    books: Sequence[IllustratedStorybook], series: BedtimeSeries
) -> str | None:
    for book in books:
        if series.protagonist_zh in book.protagonist or series.id in book.theme:
            return book.title_zh
    return None


def _build_offline_bedtime_tale(
    *,
    child: ChildProfile,
    series: BedtimeSeries,
    day_memory: str,
    episode_num: int,
) -> tuple[str, str, list[IllustratedStoryPage]]:
    memory_clause = (
        f"它把“{day_memory}”这个甜甜的小回忆折成一颗小星星，"
        if day_memory
        else "它把白天玩过的小游戏折成一颗亮晶晶的小星星，"
    )
    en_memory = "a sweet memory from today" if day_memory else "a happy game from today"
    ep_suffix = f"（第 {episode_num} 晚）" if episode_num > 1 else ""
    title_zh = f"{series.title_zh}的晚安之旅{ep_suffix}"
    title_en = f"{series.title_en} · Night {episode_num}"
    pages = [
        IllustratedStoryPage(
            page_number=1,
            english_text=f"Soft moonlight glows over {series.protagonist_en}.",
            chinese_caption=(
                f"夜幕轻轻落下来，{series.setting_zh}变得暖洋洋、静悄悄的，{series.protagonist_zh}伸了个大大的懒腰。"
            ),
            highlight_words=["moonlight", "soft"],
        ),
        IllustratedStoryPage(
            page_number=2,
            english_text=f"{series.protagonist_en} keeps {en_memory} in a warm pocket.",
            chinese_caption=f"{memory_clause}轻轻放进软绵绵的晚安小口袋里，嘴角弯成弯弯的月牙。",
            highlight_words=["warm", "star"],
        ),
        IllustratedStoryPage(
            page_number=3,
            english_text="Breathe in slowly... breathe out gently... the wind whispers shhh.",
            chinese_caption=f"{series.lullaby_cue_zh}。微风像羽毛一样扫过窗台，沙沙沙地哼起摇篮曲。",
            highlight_words=["slowly", "gently"],
        ),
        IllustratedStoryPage(
            page_number=4,
            english_text="Goodnight little toys, goodnight bright stars, goodnight warm moon.",
            chinese_caption="“晚安小积木，晚安小绘本，晚安窗外眨眼睛的小星星。”小伙伴盖好蓬松的小被子，打了个甜甜的哈欠。",
            highlight_words=["goodnight", "stars"],
        ),
        IllustratedStoryPage(
            page_number=5,
            english_text="Close your eyes, sweet dreams, goodnight.",
            chinese_caption=f"{child.display_name}也跟着轻轻闭上小眼睛吧，明天醒来还有新的温暖故事在等你。晚安，好梦。",
            highlight_words=["sleep", "goodnight"],
        ),
    ]
    return title_zh, title_en, pages


def generate_bedtime_tale(
    *,
    user_id: str,
    child: ChildProfile,
    book_store: StorybookRepository,
    gateway: LLMGateway,
    series_id: str = "moon_bunny",
    child_day_memory: str = "",
    mood: BedtimeMood = "calm",
) -> IllustratedStorybook:
    """Create and persist a soothing 5-page bedtime episode with series continuity."""
    series = BEDTIME_SERIES_BY_ID.get(series_id, BEDTIME_SERIES[0])
    existing_books = book_store.list_books(user_id, child.id)
    prev_title = _find_previous_episode_title(existing_books, series)
    episode_num = (
        sum(
            1
            for b in existing_books
            if series.protagonist_zh in b.protagonist or f"bedtime:{series.id}" in b.theme
        )
        + 1
    )
    clean_memory = " ".join(child_day_memory.strip().split())[:120]

    sys_prompt = (
        "你是儿童睡前哄睡故事作家，面向 3.5–7 岁孩子写 5 页温柔、低刺激、帮助入睡的双语晚安故事。"
        "严格要求：1) 绝对禁止恐怖、争吵、坏人、惊险追逐或高兴奋冲突；"
        "2) 节奏从第 1 页到第 5 页逐步放慢，第 3 页融入轻柔呼吸感，第 5 页以温柔道晚安收尾；"
        "3) 每页 english_text 用 6–14 个温柔简单的英文词（纯英文、绝不混中文），"
        "chinese_caption 用 25–55 字温暖有画面感的简体中文朗读句。"
    )
    continuity_note = f"请自然延续上一晚《{prev_title}》的温柔世界观。" if prev_title else ""
    memory_note = f"自然融入孩子今天的温馨记忆：{clean_memory}。" if clean_memory else ""
    interests_note = f"孩子平时喜欢：{', '.join(child.interests[:3])}。" if child.interests else ""
    usr_prompt = (
        f"系列主角：{series.protagonist_zh}（{series.protagonist_en}），场景：{series.setting_zh}，"
        f"氛围：{mood}，这是该系列的第 {episode_num} 晚。{continuity_note}{memory_note}{interests_note}"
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
        title_zh, title_en, pages = _build_offline_bedtime_tale(
            child=child,
            series=series,
            day_memory=clean_memory,
            episode_num=episode_num,
        )
        model_used = "bedtime-offline"

    book = IllustratedStorybook(
        id=f"bed-{uuid.uuid4().hex[:8]}",
        child_id=child.id,
        title_en=title_en,
        title_zh=title_zh,
        protagonist=f"{series.protagonist_zh} ({series.protagonist_en})",
        theme=f"bedtime:{series.id}:{mood}",
        status="ready",
        setting_en=series.setting_en,
        story_idea_zh=clean_memory or series.tagline_zh,
        pages=pages,
        model_used=model_used,
        created_at=app_now().isoformat(timespec="seconds"),
    )
    book_store.save_book(user_id, book)
    return book


def _series_badge_for(book: IllustratedStorybook) -> str:
    if book.theme.startswith("bedtime:"):
        parts = book.theme.split(":")
        series = BEDTIME_SERIES_BY_ID.get(parts[1] if len(parts) > 1 else "")
        if series is not None:
            return f"晚安连载 · {series.title_zh}"
        return "故事窝晚安番"
    return "家庭绘本馆"


def build_bedtime_playlist(
    *,
    child: ChildProfile,
    books: Sequence[IllustratedStorybook],
) -> BedtimePlaylistResponse:
    """Wrap saved storybooks into a soothing continuous bedtime playlist."""
    # Prioritize dedicated bedtime tales newest-first, followed by regular picture books newest-first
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
    bedtime_first = [*bedtime_books, *other_books]

    items: list[BedtimePlaylistItem] = []
    for book in bedtime_first:
        page_count = len(book.pages)
        est_seconds = max(45, page_count * 28)
        items.append(
            BedtimePlaylistItem(
                book=book,
                page_count=page_count,
                estimated_seconds=est_seconds,
                series_badge_zh=_series_badge_for(book),
                wind_down_intro_zh=f"调暗灯光，盖好小被子，今晚我们来听《{book.title_zh}》。",
                goodnight_outro_zh=f"《{book.title_zh}》讲完啦，{child.display_name}晚安，做个甜甜的梦。",
            )
        )

    rec_minutes = 15 if child.age_years <= 4.5 else 20
    return BedtimePlaylistResponse(
        child_id=child.id,
        child_name=child.display_name,
        night_greeting_zh=f"月亮升起来啦，{child.display_name}挑一个软绵绵的晚安故事，闭上眼睛慢慢听吧。",
        recommended_sleep_minutes=rec_minutes,
        ambient_lullaby_hint_zh="建议开启柔暗熄屏模式 + 15 分钟定时关闭，让眼睛和耳朵一起放松入睡。",
        series_catalog=list(BEDTIME_SERIES),
        items=items,
    )

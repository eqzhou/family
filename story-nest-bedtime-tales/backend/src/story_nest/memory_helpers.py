"""Low-arousal serialized bedtime memory summarization, cover rendering, and offline tales."""

from __future__ import annotations

import base64
import logging
import re
import uuid
from collections.abc import Sequence
from pathlib import Path

from qinzi_hub.domain.models import ChildProfile, IllustratedStorybook, IllustratedStoryPage
from qinzi_hub.gateway.image_studio import ImageRenderResult
from qinzi_hub.gateway.llm_gateway import LLMGateway
from qinzi_hub.safety.quota import QuotaExceededError

from story_nest.domain import BEDTIME_SOOTHE_BY_ID, BedtimeSeries, BedtimeSootheTheme

_SAFE_USER_DIR_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$")


def book_matches_bedtime_key(
    book: IllustratedStorybook, series_key: str, protagonist_zh: str
) -> bool:
    """Match books strictly per soothe theme without colliding with moon_bunny episodes."""
    theme = book.theme or ""
    if series_key in BEDTIME_SOOTHE_BY_ID:
        return f"bedtime:{series_key}" in theme
    if any(f"bedtime:{sid}" in theme for sid in BEDTIME_SOOTHE_BY_ID):
        return False
    return bool(protagonist_zh and protagonist_zh in book.protagonist) or f"bedtime:{series_key}" in theme


def extract_recent_series_memory(
    books: Sequence[IllustratedStorybook],
    series_key: str,
    protagonist_zh: str,
    persisted_memory: str = "",
) -> str:
    """Build a compact 2-sentence memory summary from persisted state or the last 2 episodes."""
    if persisted_memory.strip():
        return persisted_memory.strip()[:280]
    matches = [
        b
        for b in books
        if book_matches_bedtime_key(b, series_key, protagonist_zh)
    ][:2]
    if not matches:
        return ""
    snippets = []
    for b in matches:
        ending = b.pages[-1].chinese_caption[:55] if b.pages else ""
        snippets.append(f"《{b.title_zh}》{('（' + ending + '）') if ending else ''}")
    return f"最近两晚延续：{'；'.join(snippets)}。"[:280]


def format_next_series_memory(title_zh: str, day_memory: str, last_page_zh: str) -> str:
    """Persist a compact 2-sentence memory string after creating an episode."""
    mem_part = f"融入了“{day_memory}”" if day_memory else "陪伴宝贝安静入眠"
    tail = last_page_zh.strip()[:60]
    return f"上一晚《{title_zh}》{mem_part}。结尾：{tail}"[:280]


def render_bedtime_starry_cover(
    *,
    gateway: LLMGateway,
    user_id: str,
    book_id: str,
    series: BedtimeSeries,
    title_en: str,
    drawings_dir: Path | None,
) -> str | None:
    """Optionally render ONE low-saturation dark starry bedtime cover image for page 0."""
    prompt = (
        f"Dreamy low-saturation dark midnight-blue bedtime picture book cover illustration for '{title_en}'. "
        f"Featuring {series.protagonist_en} peacefully resting in {series.setting_en}, soft warm amber glow "
        "from a tiny lantern and crescent moon, gentle indigo clouds, calm sleepy atmosphere, delicate watercolor "
        "and soft chalk texture, eye-friendly muted low contrast, strictly no text, no letters, no watermarks."
    )
    render_fn = getattr(gateway, "render_drawing", None)
    if not callable(render_fn):
        return None
    try:
        res: ImageRenderResult = render_fn(prompt, sketch_png_bytes=None, slot_offset=0)
    except QuotaExceededError:
        raise
    except Exception as exc:
        logging.getLogger(__name__).warning("Bedtime cover render failed: %s", type(exc).__name__)
        return None
    if res.image_bytes is None:
        return None
    if drawings_dir is not None:
        if not _SAFE_USER_DIR_RE.match(user_id):
            return None
        safe_uid = user_id
        base_dir = drawings_dir.resolve()
        user_dir = (base_dir / safe_uid).resolve()
        if user_dir.parent != base_dir:
            return None
        filename = f"bed-cover-{book_id}-{uuid.uuid4().hex[:6]}.{res.ext}"
        target = (user_dir / filename).resolve()
        if target.parent != user_dir:
            return None
        user_dir.mkdir(parents=True, exist_ok=True)
        target.write_bytes(res.image_bytes)
        return f"/api/drawings/{filename}"
    mime = "image/webp" if res.ext == "webp" else "image/png"
    b64 = base64.b64encode(res.image_bytes).decode("ascii")
    return f"data:{mime};base64,{b64}"


def build_offline_bedtime_tale(
    *,
    child: ChildProfile,
    series: BedtimeSeries,
    day_memory: str,
    episode_num: int,
    soothe_theme: BedtimeSootheTheme | None = None,
    freeform_idea: str = "",
) -> tuple[str, str, list[IllustratedStoryPage]]:
    memory_src = day_memory or freeform_idea
    memory_clause = (
        f"它把“{memory_src}”这个甜甜的小回忆折成一颗小星星，"
        if memory_src
        else "它把白天玩过的小游戏折成一颗亮晶晶的小星星，"
    )
    soothe_clause = (
        f"{soothe_theme.prompt_hint_zh}，{soothe_theme.guidance_zh.rstrip('。')}。"
        if soothe_theme is not None
        else f"{series.lullaby_cue_zh}。"
    )
    en_memory = "a sweet memory from today" if memory_src else "a happy game from today"
    ep_suffix = f"（第 {episode_num} 晚）" if episode_num > 1 else ""
    base_title = soothe_theme.label_zh if soothe_theme and soothe_theme.id != "freeform" else series.title_zh
    title_zh = f"{base_title}的晚安之旅{ep_suffix}"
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
            chinese_caption=f"{soothe_clause}微风像羽毛一样扫过窗台，沙沙沙地哼起摇篮曲。",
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


def resolve_bedtime_soothe(soothe_theme_id: str, series_id: str) -> BedtimeSootheTheme | None:
    if soothe_theme_id and soothe_theme_id in BEDTIME_SOOTHE_BY_ID:
        return BEDTIME_SOOTHE_BY_ID[soothe_theme_id]
    if series_id in BEDTIME_SOOTHE_BY_ID:
        return BEDTIME_SOOTHE_BY_ID[series_id]
    return None

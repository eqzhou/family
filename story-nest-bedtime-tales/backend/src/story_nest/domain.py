"""Domain contracts and recurring bedtime series catalog for Story Nest (故事窝)."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field
from qinzi_hub.domain.models import IllustratedStorybook

BedtimeMood = Literal["calm", "cozy", "dreamy", "lullaby"]
BedtimeLanguageMode = Literal["zh", "bilingual", "en"]
ParentVoicePlayMode = Literal["before", "after", "both", "off"]


class BedtimeSootheTheme(BaseModel):
    """Curated emotional-soothing or freeform bedtime story theme."""

    id: str
    label_zh: str
    emoji: str
    prompt_hint_zh: str
    guidance_zh: str


BEDTIME_SOOTHE_THEMES: tuple[BedtimeSootheTheme, ...] = (
    BedtimeSootheTheme(
        id="soothe_dark",
        label_zh="怕黑安抚",
        emoji="🌟",
        prompt_hint_zh="黑夜是温柔的星星被子",
        guidance_zh="把夜晚描绘成温暖柔软、有萤火虫和月亮守候的安全小被窝，帮助孩子放下对黑暗的害怕。",
    ),
    BedtimeSootheTheme(
        id="soothe_room",
        label_zh="勇敢独自睡",
        emoji="🛏️",
        prompt_hint_zh="小床是专属云朵城堡",
        guidance_zh="温柔鼓励孩子在自己的小床上安心入睡，感受枕头和安抚玩偶的陪伴，爸妈就在隔壁守护。",
    ),
    BedtimeSootheTheme(
        id="soothe_kindergarten",
        label_zh="温柔入园",
        emoji="🎒",
        prompt_hint_zh="明天幼儿园有新快乐",
        guidance_zh="用轻柔期待的语气化解入园焦虑，描述好朋友、老师和放学时一定准时拥抱的约定。",
    ),
    BedtimeSootheTheme(
        id="soothe_miss",
        label_zh="想念家人",
        emoji="💌",
        prompt_hint_zh="想念会化作亮晶晶的晚安星",
        guidance_zh="告诉孩子看不见彼此的时候，爱像一根隐形暖暖的丝线一直连在一起，晚安也能送到梦里。",
    ),
    BedtimeSootheTheme(
        id="freeform",
        label_zh="自由晚安想法",
        emoji="🌙",
        prompt_hint_zh="写一句你想听的睡前小场景",
        guidance_zh="完全围绕家长或孩子提供的自由晚安想法，编织一段低刺激、缓慢温柔的睡前故事。",
    ),
)
BEDTIME_SOOTHE_BY_ID: dict[str, BedtimeSootheTheme] = {t.id: t for t in BEDTIME_SOOTHE_THEMES}


class BedtimeSeries(BaseModel):
    """Recurring bedtime protagonist and world designed for soothing nightly serialization."""

    id: str
    title_zh: str
    title_en: str
    protagonist_zh: str
    protagonist_en: str
    setting_zh: str
    setting_en: str
    icon_key: str
    accent_hex: str
    mood: BedtimeMood
    tagline_zh: str
    lullaby_cue_zh: str


BEDTIME_SERIES: tuple[BedtimeSeries, ...] = (
    BedtimeSeries(
        id="moon_bunny",
        title_zh="月光小兔软绵绵",
        title_en="Moon Bunny's Soft Pillow Town",
        protagonist_zh="月光小兔绵绵",
        protagonist_en="Mianmian the Moon Bunny",
        setting_zh="暖黄月光洒满的云朵枕头镇",
        setting_en="a quiet cloud-pillow village bathed in soft golden moonlight",
        icon_key="rabbit",
        accent_hex="#F4C97A",
        mood="cozy",
        tagline_zh="告别白天的奔跑，钻进暖暖的小被窝",
        lullaby_cue_zh="小耳朵垂下来，跟着月光慢慢深呼吸",
    ),
    BedtimeSeries(
        id="sleepy_bear",
        title_zh="星星熊的晚安树屋",
        title_en="Starry Bear's Goodnight Treehouse",
        protagonist_zh="星星小棕熊",
        protagonist_en="Little Starry Bear",
        setting_zh="萤火虫轻轻眨眼的温暖树屋",
        setting_en="a cozy wooden treehouse glowing with gentle fireflies",
        icon_key="bear",
        accent_hex="#D99B66",
        mood="calm",
        tagline_zh="给屋子里的玩具和月亮逐一道晚安",
        lullaby_cue_zh="晚安小积木，晚安小窗帘，晚安温暖的树屋",
    ),
    BedtimeSeries(
        id="cloud_whale",
        title_zh="云朵小鲸鱼慢慢游",
        title_en="Cloud Whale in the Starry Bay",
        protagonist_zh="云朵小鲸鱼泡泡",
        protagonist_en="Bubble the Little Cloud Whale",
        setting_zh="像棉花一样柔软的银河海湾",
        setting_en="a tranquil starry sky bay with gentle glowing waves",
        icon_key="fish",
        accent_hex="#88B6E6",
        mood="dreamy",
        tagline_zh="听着轻柔的浪花节奏，慢慢闭上眼睛",
        lullaby_cue_zh="吸气像海浪轻轻涌来，呼气像云朵慢慢飘远",
    ),
    BedtimeSeries(
        id="lantern_owl",
        title_zh="提灯猫头鹰波波",
        title_en="Bobo the Lantern Owl",
        protagonist_zh="提灯猫头鹰波波",
        protagonist_en="Bobo the Gentle Lantern Owl",
        setting_zh="安静飘着晚风的森林大树梢",
        setting_en="quiet forest treetops lit by a warm amber lantern",
        icon_key="bird",
        accent_hex="#C6A7E2",
        mood="lullaby",
        tagline_zh="守护森林里每一只进入梦乡的小伙伴",
        lullaby_cue_zh="森林慢慢安静啦，小树叶也在轻轻打盹",
    ),
    BedtimeSeries(
        id="paper_boat",
        title_zh="晚风小纸船",
        title_en="The Paper Boat on Moonlit Pond",
        protagonist_zh="小黄鸭与折叠小纸船",
        protagonist_en="Little Yellow Duck on a Paper Boat",
        setting_zh="倒映着弯弯月亮的安静荷塘",
        setting_en="a peaceful moonlit lotus pond swaying softly in the night breeze",
        icon_key="duck",
        accent_hex="#8EC5A8",
        mood="calm",
        tagline_zh="把今天开心的小记忆装进小纸船，漂进甜梦",
        lullaby_cue_zh="轻轻摇呀摇，带着今天的微笑进入梦乡",
    ),
)

BEDTIME_SERIES_BY_ID: dict[str, BedtimeSeries] = {s.id: s for s in BEDTIME_SERIES}


class CreateBedtimeTaleReq(BaseModel):
    """Request payload for generating a new low-arousal serialized bedtime story."""

    series_id: str = Field(default="moon_bunny", min_length=1, max_length=32)
    child_day_memory: str = Field(default="", max_length=160)
    mood: BedtimeMood = "calm"
    language_mode: BedtimeLanguageMode = "bilingual"
    soothe_theme: str = Field(default="", max_length=32)
    freeform_idea: str = Field(default="", max_length=200)
    generate_cover: bool = False


class UpdateBedtimePreferencesReq(BaseModel):
    """Update per-child parent goodnight voice recording binding & playback timing."""

    parent_voice_media_id: str | None = Field(default=None, max_length=64)
    play_parent_voice_mode: ParentVoicePlayMode | None = None


class BedtimePlaylistItem(BaseModel):
    """Single storybook prepared for night-mode continuous playback."""

    book: IllustratedStorybook
    page_count: int
    estimated_seconds: int
    series_badge_zh: str
    wind_down_intro_zh: str
    goodnight_outro_zh: str


class BedtimePlaylistResponse(BaseModel):
    """Complete bedtime nest view for a child: recurring series + continuous sleep playlist."""

    child_id: str
    child_name: str
    night_greeting_zh: str
    recommended_sleep_minutes: int
    ambient_lullaby_hint_zh: str
    series_catalog: list[BedtimeSeries]
    soothe_themes: list[BedtimeSootheTheme] = Field(default_factory=list)
    parent_voice_media_id: str = ""
    parent_voice_url: str = ""
    play_parent_voice_mode: ParentVoicePlayMode = "both"
    items: list[BedtimePlaylistItem]

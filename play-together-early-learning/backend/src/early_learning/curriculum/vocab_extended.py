"""Extended vocabulary entries (family, body, weather, feeling, home/clothes, extra CVC)."""

from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from early_learning.curriculum.catalog import VocabWord

# Distinct emoji/visual hints for words sharing a watercolor illustration anchor.
SHARED_ICON_BADGES: dict[str, tuple[str, str]] = {
    "bunny": ("🐰", "绒毛小兔"),
    "ram": ("🐏", "弯角公羊"),
    "cub": ("🧸", "熊宝宝"),
    "kit": ("🐈", "奶猫宝宝"),
    "pup": ("🐕", "小狗宝宝"),
    "kid": ("🐐", "小小山羊"),
    "mug": ("☕", "带柄马克杯"),
    "cup": ("🥤", "小水杯"),
    "sip": ("🧋", "小口喝水"),
    "cap": ("🧢", "鸭舌帽"),
    "hat": ("🎩", "大檐帽"),
    "hop": ("🦘", "单脚跳一跳"),
    "jump": ("⬆️", "双脚蹦高高"),
    "nap": ("😴", "午睡小盹"),
    "sleep": ("🌙", "夜晚睡觉"),
    "cat": ("🐱", "猫咪"),
    "dog": ("🐶", "狗狗"),
    "bear": ("🐻", "大棕熊"),
    "goat": ("🐐", "山羊"),
    "rabbit": ("🐇", "长耳兔"),
    "dinosaur": ("🦖", "恐龙"),
}


def build_extended_vocab(word_cls: type[VocabWord]) -> tuple[VocabWord, ...]:
    """Return 32 curated family, body, weather, feeling, clothes/home & CVC words."""
    return (
        # Family (7)
        word_cls("mom", "mom", "family", "E0", "mom", "#EC4899", "/m/ - /ɒ/ - /m/", "妈妈", ("m", "o", "m"), "👩", "温柔妈妈"),
        word_cls("dad", "dad", "family", "E0", "dad", "#3B82F6", "/d/ - /æ/ - /d/", "爸爸", ("d", "a", "d"), "👨", "高大爸爸"),
        word_cls("baby", "baby", "family", "E0", "baby", "#F472B6", "/b/ baby", "小宝宝", None, "👶", "可爱宝宝"),
        word_cls("sister", "sister", "family", "E1", "sister", "#A855F7", "/s/ sister", "姐姐/妹妹", None, "👧", "女孩子"),
        word_cls("brother", "brother", "family", "E1", "brother", "#0EA5E9", "/b/ brother", "哥哥/弟弟", None, "👦", "男孩子"),
        word_cls("grandma", "grandma", "family", "E2", "grandma", "#D97706", "/g/ grandma", "外婆/奶奶", None, "👵", "白发奶奶"),
        word_cls("grandpa", "grandpa", "family", "E2", "grandpa", "#78716C", "/g/ grandpa", "外公/爷爷", None, "👴", "慈祥爷爷"),
        # Body (6) — nose & hands stay in catalog.py under "body"
        word_cls("eye", "eye", "body", "E0", "star", "#0EA5E9", "/aɪ/ eye", "眼睛", None, "👀", "看世界"),
        word_cls("ear", "ear", "body", "E0", "ear", "#F59E0B", "/ɪə/ ear", "耳朵", None, "👂", "听声音"),
        word_cls("mouth", "mouth", "body", "E0", "mouth", "#EF4444", "/m/ mouth", "嘴巴", None, "👄", "说话笑"),
        word_cls("head", "head", "body", "E1", "head", "#F97316", "/h/ head", "小脑袋", None, "🙂", "小脑袋"),
        word_cls("arm", "arm", "body", "E1", "clap", "#10B981", "/ɑː/ arm", "手臂", None, "💪", "摆手臂"),
        word_cls("foot", "foot", "body", "E1", "run", "#8B5CF6", "/f/ foot", "小脚丫", None, "🦶", "小脚丫"),
        # Weather (5)
        word_cls("rain", "rain", "weather", "E1", "umbrella", "#3B82F6", "/r/ rain", "下雨", None, "🌧️", "小雨滴"),
        word_cls("cloud", "cloud", "weather", "E1", "color_blue", "#60A5FA", "/k/ cloud", "云朵", None, "☁️", "软云朵"),
        word_cls("wind", "wind", "weather", "E2", "kite", "#14B8A6", "/w/ wind", "大风", None, "🌬️", "吹吹风"),
        word_cls("snow", "snow", "weather", "E2", "igloo", "#38BDF8", "/s/ snow", "下雪", None, "❄️", "白雪花"),
        word_cls("rainbow", "rainbow", "weather", "E3", "color_pink", "#EC4899", "/r/ rainbow", "彩虹", None, "🌈", "七色彩虹"),
        # Feelings (4)
        word_cls("happy", "happy", "feeling", "E0", "sun", "#F59E0B", "/h/ happy", "开心", None, "😊", "笑眯眯"),
        word_cls("sad", "sad", "feeling", "E1", "color_blue", "#6366F1", "/s/ - /æ/ - /d/", "难过", ("s", "a", "d"), "😢", "掉眼泪"),
        word_cls("sleepy", "sleepy", "feeling", "E2", "sleep", "#8B5CF6", "/s/ sleepy", "困困的", None, "🥱", "打哈欠"),
        word_cls("excited", "excited", "feeling", "E3", "star", "#F97316", "/ɪk/ excited", "好兴奋", None, "🤩", "眼睛亮"),
        # Clothes & Home (6)
        word_cls("shoe", "shoe", "home", "E1", "run", "#D97316", "/ʃ/ shoe", "鞋子", None, "👟", "穿鞋子"),
        word_cls("coat", "coat", "home", "E2", "color_orange", "#EA580C", "/k/ coat", "外套", None, "🧥", "暖外套"),
        word_cls("dress", "dress", "home", "E2", "color_pink", "#EC4899", "/d/ dress", "连衣裙", None, "👗", "漂亮裙"),
        word_cls("bed", "bed", "home", "E1", "sleep", "#6366F1", "/b/ - /e/ - /d/", "小床", ("b", "e", "d"), "🛏️", "软软床"),
        word_cls("chair", "chair", "home", "E2", "box", "#B45309", "/tʃ/ chair", "椅子", None, "🪑", "小椅子"),
        word_cls("book", "book", "home", "E0", "studio_storybook", "#0EA5E9", "/b/ book", "书本", None, "📖", "翻绘本"),
        # Extra high-frequency CVC anchors (4)
        word_cls("pen", "pen", "home", "E2", "studio_palette", "#2563EB", "/p/ - /e/ - /n/", "水彩笔", ("p", "e", "n"), "🖊️", "写写画"),
        word_cls("map", "map", "object", "E3", "star_blue", "#0D9488", "/m/ - /æ/ - /p/", "藏宝图", ("m", "a", "p"), "🗺️", "寻宝图"),
        word_cls("log", "log", "object", "E3", "color_brown", "#92400E", "/l/ - /ɒ/ - /g/", "圆木头", ("l", "o", "g"), "🪵", "大圆木"),
        word_cls("net", "net", "object", "E3", "fish", "#0891B2", "/n/ - /e/ - /t/", "小渔网", ("n", "e", "t"), "🥅", "捕鱼网"),
    )

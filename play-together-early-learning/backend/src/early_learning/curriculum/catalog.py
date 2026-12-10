"""Zero-foundation spiral curriculum catalog for Math (M0-M3) and English (E0-E3)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

MathStage = Literal["M0", "M1", "M2", "M3"]
EnglishStage = Literal["E0", "E1", "E2", "E3"]


@dataclass(frozen=True, slots=True)
class VocabWord:
    """Zero-base vocabulary entry (child UI never renders parent_note_zh)."""

    id: str
    word: str
    category: Literal["color", "number", "animal", "food", "object", "body_family", "action"]
    stage: EnglishStage
    icon_key: str
    color_hex: str
    phonics_sound: str
    parent_note_zh: str
    cvc_letters: tuple[str, str, str] | None = None


MATH_SKILLS_BY_STAGE: dict[str, list[str]] = {
    "M0": ["count_1_5", "subitize_5", "flash_subitize", "compare_amount", "pattern_ab"],
    "M1": ["count_6_10", "bonds_5", "bonds_10", "plate_split", "compare_diff", "add_sub_10"],
    "M2": [
        "place_value_20",
        "number_line_hop",
        "make_ten_add",
        "break_ten_sub",
        "mini_shop_coins",
        "balance_logic",
    ],
    "M3": ["word_problem_1step", "reverse_story", "fair_share"],
}

MATH_SKILL_TITLES_ZH: dict[str, str] = {
    "count_1_5": "1–5 一一对应点数",
    "subitize_5": "五格阵一眼识数",
    "flash_subitize": "快闪群组一眼识数",
    "compare_amount": "比一比谁多谁少",
    "compare_diff": "排队手拉手比多几少几",
    "pattern_ab": "颜色形状规律小火车",
    "count_6_10": "6–10 十格阵识数",
    "bonds_5": "5 的数字分合树",
    "bonds_10": "凑 10 好朋友分合",
    "plate_split": "自由分盘找全部分法",
    "add_sub_10": "10 以内合起来与拿走",
    "place_value_20": "11–20 十进位（一捆十与单根）",
    "number_line_hop": "心理数轴青蛙跳步与估位",
    "make_ten_add": "20 以内凑十法进位加",
    "break_ten_sub": "20 以内破十法退位减",
    "mini_shop_coins": "绘本小商店凑钱与找零",
    "balance_logic": "等臂天平推理",
    "word_problem_1step": "生活情境一步建模",
    "reverse_story": "逆向还原求原来有几个",
    "fair_share": "公平分一半（乘除法萌芽）",
    "ordinal_queue": "动物排队第几个与左右方位",
    "symmetry_mirror": "镜像对称小画家",
    "clock_time": "绘本魔法小闹钟（整点半点）",
    "hundred_skip": "百数表与 2/5/10 跳数规律",
    "toddler_feed": "宝宝按数取物喂小恐龙",
    "toddler_sort": "宝宝多维分类装篮子",
    "toddler_size": "宝宝大小长短排排队",
    "toddler_shape": "宝宝图形与方位认知",
    "buggy_robot_audit": "AI 素养·抓迷糊机器人错题",
}

COUNTABLE_ICONS: tuple[tuple[str, str], ...] = (
    ("strawberry", "颗草莓"),
    ("apple", "个红苹果"),
    ("star", "颗小星星"),
    ("rabbit", "只小兔子"),
    ("dino", "只小恐龙"),
    ("car", "辆小汽车"),
    ("frog", "只小青蛙"),
    ("duck", "只小黄鸭"),
)

# 72 carefully curated words (E0 -> E3)
CORE_VOCAB: tuple[VocabWord, ...] = (
    # Colors (8)
    VocabWord(
        "red", "red", "color", "E0", "color_red", "#EF4444", "/r/ red", "红色", ("r", "e", "d")
    ),
    VocabWord("blue", "blue", "color", "E0", "color_blue", "#3B82F6", "/b/ blue", "蓝色"),
    VocabWord("yellow", "yellow", "color", "E0", "color_yellow", "#F59E0B", "/j/ yellow", "黄色"),
    VocabWord("green", "green", "color", "E0", "color_green", "#10B981", "/g/ green", "绿色"),
    VocabWord("orange", "orange", "color", "E1", "color_orange", "#F97316", "/ɒ/ orange", "橙色"),
    VocabWord("pink", "pink", "color", "E1", "color_pink", "#EC4899", "/p/ pink", "粉色"),
    VocabWord("purple", "purple", "color", "E1", "color_purple", "#8B5CF6", "/p/ purple", "紫色"),
    VocabWord("brown", "brown", "color", "E2", "color_brown", "#92400E", "/b/ brown", "棕色"),
    # Numbers (10)
    VocabWord("one", "one", "number", "E0", "num_1", "#F59E0B", "1 one", "数字 1"),
    VocabWord("two", "two", "number", "E0", "num_2", "#3B82F6", "2 two", "数字 2"),
    VocabWord("three", "three", "number", "E0", "num_3", "#10B981", "3 three", "数字 3"),
    VocabWord("four", "four", "number", "E0", "num_4", "#EC4899", "4 four", "数字 4"),
    VocabWord("five", "five", "number", "E0", "num_5", "#8B5CF6", "5 five", "数字 5"),
    VocabWord(
        "six", "six", "number", "E1", "num_6", "#EF4444", "/s/ six", "数字 6", ("s", "i", "x")
    ),
    VocabWord("seven", "seven", "number", "E1", "num_7", "#06B6D4", "/s/ seven", "数字 7"),
    VocabWord("eight", "eight", "number", "E1", "num_8", "#F97316", "8 eight", "数字 8"),
    VocabWord("nine", "nine", "number", "E1", "num_9", "#6366F1", "/n/ nine", "数字 9"),
    VocabWord(
        "ten", "ten", "number", "E1", "num_10", "#14B8A6", "/t/ ten", "数字 10", ("t", "e", "n")
    ),
    # Animals (12)
    VocabWord(
        "cat", "cat", "animal", "E0", "cat", "#F59E0B", "/k/ - /æ/ - /t/", "小猫", ("c", "a", "t")
    ),
    VocabWord(
        "dog", "dog", "animal", "E0", "dog", "#92400E", "/d/ - /ɒ/ - /g/", "小狗", ("d", "o", "g")
    ),
    VocabWord("duck", "duck", "animal", "E0", "duck", "#FBBF24", "/d/ duck", "小鸭子"),
    VocabWord("frog", "frog", "animal", "E0", "frog", "#10B981", "/f/ frog", "小青蛙"),
    VocabWord("rabbit", "rabbit", "animal", "E0", "rabbit", "#EC4899", "/r/ rabbit", "小兔子"),
    VocabWord("bear", "bear", "animal", "E0", "bear", "#B45309", "/b/ bear", "小熊"),
    VocabWord(
        "pig", "pig", "animal", "E1", "pig", "#F472B6", "/p/ - /ɪ/ - /g/", "小猪", ("p", "i", "g")
    ),
    VocabWord(
        "hen", "hen", "animal", "E2", "hen", "#EA580C", "/h/ - /e/ - /n/", "母鸡", ("h", "e", "n")
    ),
    VocabWord(
        "fox", "fox", "animal", "E2", "fox", "#F97316", "/f/ - /ɒ/ - /ks/", "狐狸", ("f", "o", "x")
    ),
    VocabWord(
        "bug", "bug", "animal", "E2", "bug", "#EF4444", "/b/ - /ʌ/ - /g/", "小甲虫", ("b", "u", "g")
    ),
    VocabWord("fish", "fish", "animal", "E1", "fish", "#0EA5E9", "/f/ fish", "小鱼"),
    VocabWord("bird", "bird", "animal", "E1", "bird", "#38BDF8", "/b/ bird", "小鸟"),
    # Food & Objects (10)
    VocabWord("apple", "apple", "food", "E0", "apple", "#EF4444", "/æ/ apple", "苹果"),
    VocabWord("banana", "banana", "food", "E0", "banana", "#FACC15", "/b/ banana", "香蕉"),
    VocabWord("milk", "milk", "food", "E0", "milk", "#60A5FA", "/m/ milk", "牛奶"),
    VocabWord("egg", "egg", "food", "E1", "egg", "#FDE047", "/e/ egg", "鸡蛋"),
    VocabWord(
        "sun", "sun", "object", "E1", "sun", "#F59E0B", "/s/ - /ʌ/ - /n/", "太阳", ("s", "u", "n")
    ),
    VocabWord("star", "star", "object", "E0", "star", "#FBBF24", "/s/ star", "星星"),
    VocabWord(
        "bus", "bus", "object", "E2", "bus", "#F59E0B", "/b/ - /ʌ/ - /s/", "巴士", ("b", "u", "s")
    ),
    VocabWord(
        "cup", "cup", "object", "E2", "cup", "#38BDF8", "/k/ - /ʌ/ - /p/", "杯子", ("c", "u", "p")
    ),
    VocabWord(
        "hat", "hat", "object", "E2", "hat", "#8B5CF6", "/h/ - /æ/ - /t/", "帽子", ("h", "a", "t")
    ),
    VocabWord(
        "box", "box", "object", "E2", "box", "#D97706", "/b/ - /ɒ/ - /ks/", "盒子", ("b", "o", "x")
    ),
    # TPR Actions & Body (8)
    VocabWord("jump", "jump", "action", "E0", "jump", "#10B981", "/dʒ/ jump!", "跳一跳"),
    VocabWord("clap", "clap", "action", "E0", "clap", "#F59E0B", "/k/ clap!", "拍拍手"),
    VocabWord(
        "run", "run", "action", "E0", "run", "#3B82F6", "/r/ - /ʌ/ - /n/", "跑一跑", ("r", "u", "n")
    ),
    VocabWord("stop", "stop", "action", "E0", "stop", "#EF4444", "/s/ stop!", "停下来"),
    VocabWord("spin", "spin", "action", "E1", "spin", "#8B5CF6", "/s/ spin!", "转个圈"),
    VocabWord("sleep", "sleep", "action", "E0", "sleep", "#6366F1", "/s/ sleep", "睡觉啦"),
    VocabWord("nose", "nose", "body_family", "E0", "nose", "#F97316", "/n/ nose", "鼻子"),
    VocabWord("hands", "hands", "body_family", "E0", "hands", "#EC4899", "/h/ hands", "小手"),
    # E3: familiar picture anchors with richer vocabulary and CVC practice.
    VocabWord("goat", "goat", "animal", "E3", "goat", "#10B981", "/g/ - /əʊ/ - /t/", "山羊"),
    VocabWord("lion", "lion", "animal", "E3", "lion", "#10B981", "/l/ - /aɪ/ - /ən/", "狮子"),
    VocabWord(
        "octopus",
        "octopus",
        "animal",
        "E3",
        "octopus",
        "#10B981",
        "/ɒ/ - /k/ - /t/ - /ə/ - /p/ - /ə/ - /s/",
        "章鱼",
    ),
    VocabWord(
        "zebra", "zebra", "animal", "E3", "zebra", "#10B981", "/z/ - /e/ - /b/ - /r/ - /ə/", "斑马"
    ),
    VocabWord(
        "dinosaur",
        "dinosaur",
        "animal",
        "E3",
        "dino",
        "#10B981",
        "/d/ - /aɪ/ - /n/ - /ə/ - /s/ - /ɔː/",
        "恐龙",
    ),
    VocabWord(
        "strawberry",
        "strawberry",
        "food",
        "E3",
        "strawberry",
        "#10B981",
        "/s/ - /t/ - /r/ - /ɔː/ - /b/ - /e/ - /r/ - /i/",
        "草莓",
    ),
    VocabWord(
        "watermelon",
        "watermelon",
        "food",
        "E3",
        "watermelon",
        "#10B981",
        "/w/ - /ɔː/ - /t/ - /ə/ - /m/ - /e/ - /l/ - /ə/ - /n/",
        "西瓜",
    ),
    VocabWord("car", "car", "object", "E3", "car", "#10B981", "/k/ - /ɑː/", "小汽车"),
    VocabWord("kite", "kite", "object", "E3", "kite", "#10B981", "/k/ - /aɪ/ - /t/", "风筝"),
    VocabWord(
        "umbrella",
        "umbrella",
        "object",
        "E3",
        "umbrella",
        "#10B981",
        "/ʌ/ - /m/ - /b/ - /r/ - /e/ - /l/ - /ə/",
        "雨伞",
    ),
    VocabWord(
        "van", "van", "object", "E3", "van", "#10B981", "/v/ - /æ/ - /n/", "小货车", ("v", "a", "n")
    ),
    VocabWord(
        "igloo", "igloo", "object", "E3", "igloo", "#10B981", "/ɪ/ - /g/ - /l/ - /uː/", "冰屋"
    ),
    VocabWord(
        "queen", "queen", "body_family", "E3", "queen", "#10B981", "/k/ - /w/ - /iː/ - /n/", "女王"
    ),
    VocabWord(
        "bunny", "bunny", "animal", "E3", "rabbit", "#10B981", "/b/ - /ʌ/ - /n/ - /i/", "小兔子"
    ),
    VocabWord(
        "ram", "ram", "animal", "E3", "goat", "#10B981", "/r/ - /æ/ - /m/", "公羊", ("r", "a", "m")
    ),
    VocabWord(
        "cub",
        "cub",
        "animal",
        "E3",
        "bear",
        "#10B981",
        "/k/ - /ʌ/ - /b/",
        "小熊崽",
        ("c", "u", "b"),
    ),
    VocabWord(
        "kit", "kit", "animal", "E3", "cat", "#10B981", "/k/ - /ɪ/ - /t/", "幼猫", ("k", "i", "t")
    ),
    VocabWord(
        "pup", "pup", "animal", "E3", "dog", "#10B981", "/p/ - /ʌ/ - /p/", "幼犬", ("p", "u", "p")
    ),
    VocabWord(
        "kid",
        "kid",
        "animal",
        "E3",
        "goat",
        "#10B981",
        "/k/ - /ɪ/ - /d/",
        "小山羊",
        ("k", "i", "d"),
    ),
    VocabWord(
        "mug", "mug", "object", "E3", "cup", "#10B981", "/m/ - /ʌ/ - /g/", "马克杯", ("m", "u", "g")
    ),
    VocabWord(
        "cap", "cap", "object", "E3", "hat", "#10B981", "/k/ - /æ/ - /p/", "鸭舌帽", ("c", "a", "p")
    ),
    VocabWord(
        "hop",
        "hop",
        "action",
        "E3",
        "jump",
        "#10B981",
        "/h/ - /ɒ/ - /p/",
        "单脚跳",
        ("h", "o", "p"),
    ),
    VocabWord(
        "sip", "sip", "action", "E3", "cup", "#10B981", "/s/ - /ɪ/ - /p/", "小口喝", ("s", "i", "p")
    ),
    VocabWord(
        "nap",
        "nap",
        "action",
        "E3",
        "sleep",
        "#10B981",
        "/n/ - /æ/ - /p/",
        "打个盹",
        ("n", "a", "p"),
    ),
)

VOCAB_BY_ID: dict[str, VocabWord] = {w.id: w for w in CORE_VOCAB}

STAGE_UNLOCK_ORDER_MATH: tuple[MathStage, ...] = ("M0", "M1", "M2", "M3")
STAGE_UNLOCK_ORDER_ENGLISH: tuple[EnglishStage, ...] = ("E0", "E1", "E2", "E3")

TPR_LIVING_ROOM_TEMPLATES: tuple[tuple[str, str], ...] = (
    (
        "Let's jump like a green frog! One, two, three, JUMP!",
        "爸妈示范学小青蛙蹲下跳 3 次，每次喊 one, two, three, JUMP!",
    ),
    (
        "Clap your hands! Fast, fast, fast... and STOP!",
        "带孩子快速拍手，听到 STOP 时立刻变成木头人定住不动！",
    ),
    (
        "Touch your nose! Touch your hands! Now find something RED!",
        "先摸摸鼻子和小手，然后一起跑去客厅指一样红色的物品！",
    ),
    (
        "Walk like a big bear... stomp, stomp... now go to sleep, shhh!",
        "像大熊一样重重迈步，听到 sleep 时假装闭眼打呼噜～",
    ),
)

"""18-card rotating zero-screen living-room Math deck for 3.5yo pre-number sense."""

from __future__ import annotations

import random
import uuid
from dataclasses import dataclass

from early_learning.english_engine.director_cards import DirectorCard


@dataclass(frozen=True, slots=True)
class _MathCardTemplate:
    domain_group: str
    skill_id: str
    title_zh: str
    spoken_cue: str
    script_zh: str
    props_zh: str
    icon_key: str
    duration_minutes: int = 3


_LIVING_ROOM_MATH_DECK: tuple[_MathCardTemplate, ...] = (
    # --- Group 1: 一一对应与按数取物 (4 cards) ---
    _MathCardTemplate(
        "counting",
        "toddler_feed",
        "给玩偶搭小路（按数取物 1–5）",
        "One, two, three! Let's count the blocks!",
        "和孩子给{fav}搭小路。摆好 **3 块大积木**，先示范点一块数一个，再请孩子试试。",
        "3 块大积木",
        "strawberry",
        4,
    ),
    _MathCardTemplate(
        "counting",
        "count_1_5",
        "餐桌摆碗筷（一对一对应）",
        "One spoon for each bowl!",
        "晚饭前请孩子当小帮手：家里有几个人就拿几把勺子，每只碗旁边正好放 **1 把勺子**，直观感受‘一样多、一个对一个’！",
        "家庭餐碗与儿童勺子",
        "cup",
        3,
    ),
    _MathCardTemplate(
        "counting",
        "count_1_5",
        "听一听，拍一拍（听觉点数）",
        "Listen! Clap, clap, clap! Now clap three times!",
        "慢慢拍手 **3 下**，请孩子跟着拍 3 下。也可以用手轻轻拍腿，一起数一、二、三。",
        "客厅空地即可，无需道具",
        "frog",
        3,
    ),
    _MathCardTemplate(
        "counting",
        "toddler_feed",
        "袜子好朋友找配对（2 个一组）",
        "Find the matching pair! One, two socks!",
        "拿出 3–4 双洗好的袜子打乱堆在床上，请孩子把花色相同的两只配成一对，数一数一共有几双好朋友。",
        "3–4 双干净袜子或鞋子",
        "rabbit",
        3,
    ),
    # --- Group 2: 多维分类归类 (4 cards) ---
    _MathCardTemplate(
        "sorting",
        "toddler_sort",
        "颜色快递员（按颜色分类）",
        "Put the RED toys here, and the BLUE toys there!",
        "把红蓝两件玩具分别放进两个篮子做示范。请孩子把剩下的玩具放进同色的篮子。",
        "两个收纳篮和红蓝两色的大玩具各 2 件",
        "color_red",
        4,
    ),
    _MathCardTemplate(
        "sorting",
        "toddler_sort",
        "水果和玩具（按功能分类）",
        "Point to a fruit! Now point to a toy!",
        "一起翻绘本，轮流指一指水果和玩具。找到一种就说说它的名字。",
        "画有水果和玩具的绘本或大图卡",
        "apple",
        3,
    ),
    _MathCardTemplate(
        "sorting",
        "toddler_sort",
        "软绵绵 vs 硬邦邦（触觉分类）",
        "Touch it! Soft or hard? Let's sort!",
        "伸手摸一摸毛绒玩偶、抱枕、积木、不锈钢勺子，把‘软软的’和‘硬硬的’分成两堆。",
        "毛绒玩具、抱枕、木积木、勺子",
        "bear",
        3,
    ),
    _MathCardTemplate(
        "sorting",
        "toddler_sort",
        "有轮子 vs 没轮子（特征分类）",
        "Does it have wheels? Vroom vroom!",
        "请孩子把玩具箱里‘有轮子会跑的’小车排一队，‘没轮子的’积木或玩偶排另一队，再数哪一队玩具更多！",
        "玩具小车与普通玩偶若干",
        "car",
        3,
    ),
    # --- Group 3: 大小、高矮、长短、轻重与容量 (4 cards) ---
    _MathCardTemplate(
        "measure",
        "toddler_size",
        "叠高楼比高矮（高矮比较）",
        "Tall tower, short tower! Which one is taller?",
        "爸爸和孩子各搭一座积木塔，先目测猜‘谁的更高’，再把两座塔并排靠在一起对齐底部验证！",
        "积木或纸杯若干",
        "box",
        4,
    ),
    _MathCardTemplate(
        "measure",
        "toddler_size",
        "大小碗套娃排队（大小排序）",
        "Small, medium, big! Put them in order!",
        "找 3 个大小明显不同的碗或杯子，请孩子先挑出‘最大的’、再找‘最小的’，按从小到大排成一排或叠进套娃。",
        "3–4 个不同大小的塑料碗或杯子",
        "duck",
        3,
    ),
    _MathCardTemplate(
        "measure",
        "toddler_size",
        "小杯倒水实验室（容量直觉）",
        "Pour, pour, pour! Which cup holds MORE water?",
        "大人在桌上放好托盘和两个塑料杯，陪孩子把小杯装满水倒进大杯，看看大杯还有多少空位。",
        "托盘和一大一小两个塑料水杯",
        "fish",
        4,
    ),
    _MathCardTemplate(
        "measure",
        "toddler_size",
        "小手天平掂轻重（重量直觉）",
        "Heavy or light? Feel with both hands!",
        "让孩子左手托一个大苹果、右手托一块海绵或纸巾，轻轻掂一掂感受哪边手往下沉（更重）、哪边轻飘飘！",
        "一个水果 + 一块纸巾/小毛绒玩具",
        "banana",
        3,
    ),
    # --- Group 4: 空间方位与基础形状 (3 cards) ---
    _MathCardTemplate(
        "spatial",
        "toddler_shape",
        "客厅形状侦探（找圆形与方形）",
        "Find a CIRCLE! Find a SQUARE!",
        "一起摸摸圆圆的碗口，再沿着正方形纸片的边摸一圈，数数四条一样长的边和四个直角。",
        "圆口碗和正方形纸片",
        "sun",
        3,
    ),
    _MathCardTemplate(
        "spatial",
        "toddler_shape",
        "小玩偶躲猫猫（上下里外方位）",
        "On the box! Inside the box! Under the chair!",
        "拿一只{fav}小玩偶和一个纸盒，轮流下口令：‘把玩偶放到盒子里面 / 盒子上面 / 椅子下面 / 妈妈后面’，建立空间方位词。",
        "1 个小玩偶 + 1 个空盒子",
        "cat",
        3,
    ),
    _MathCardTemplate(
        "spatial",
        "compare_amount",
        "比一比谁的积木多（一一拉手比多少）",
        "Which pile has MORE? Let's match them!",
        "左边放 **4 块积木**，右边放 **2 块积木**，先猜哪边多，再教孩子把两边积木一对一并排对齐，一起数数多出来的 2 块！",
        "6 块积木或小饼干",
        "star",
        3,
    ),
    # --- Group 5: 规律排队与节奏 (3 cards) ---
    _MathCardTemplate(
        "pattern",
        "pattern_ab",
        "餐桌规律小火车（ABAB 排队）",
        "Big, small, big, small... what comes next?",
        "用家里物品摆出 **‘大勺、小勺、大勺、小勺’**（或大积木、小积木交替），指着最后空位问孩子：‘下一个轮到谁上车啦？’",
        "大小勺子各 3 把，或两种大小的积木",
        "bus",
        3,
    ),
    _MathCardTemplate(
        "pattern",
        "pattern_ab",
        "身体节奏律动（拍腿—拍手规律）",
        "Tap knees, clap hands! Tap knees, clap hands!",
        "爸妈带孩子做‘拍拍腿 → 拍拍手 → 拍拍腿 → 拍拍手’的 AB 身体规律操，停下来问孩子：‘下一步该拍哪里啦？’",
        "无需道具，客厅或床边即可",
        "clap",
        3,
    ),
    _MathCardTemplate(
        "pattern",
        "toddler_size",
        "铅笔蜡笔比长短（对齐一端！）",
        "Line them up! Which crayon is longer?",
        "拿一长一短两支蜡笔或吸管，故意错开摆放问哪根长，再教孩子把**底部对齐**看顶端——从小建立测量对齐意识！",
        "两支长短不同的蜡笔或吸管",
        "dino",
        3,
    ),
)


def sample_living_room_math_cards(
    *,
    interests: list[str] | None = None,
    count: int = 3,
    seed: int | None = None,
) -> list[DirectorCard]:
    """Sample diverse non-repeating math play cards across distinct pre-number domains."""
    rng = random.Random(seed)
    fav = (interests or ["小恐龙"])[0]

    by_group: dict[str, list[_MathCardTemplate]] = {}
    for tpl in _LIVING_ROOM_MATH_DECK:
        by_group.setdefault(tpl.domain_group, []).append(tpl)

    groups = list(by_group.keys())
    rng.shuffle(groups)
    chosen_templates: list[_MathCardTemplate] = []
    for grp in groups[:count]:
        chosen_templates.append(rng.choice(by_group[grp]))

    cards: list[DirectorCard] = []
    for idx, tpl in enumerate(chosen_templates):
        cards.append(
            DirectorCard(
                card_id=f"dir-m{idx + 1}-{uuid.uuid4().hex[:6]}",
                domain="math",
                skill_id=tpl.skill_id,
                title_zh=f"数学卡 {idx + 1}：{tpl.title_zh}",
                spoken_english_cue=tpl.spoken_cue,
                parent_script_zh=tpl.script_zh.format(fav=fav),
                props_needed_zh=tpl.props_zh,
                icon_key=tpl.icon_key,
                duration_minutes=tpl.duration_minutes,
            )
        )
    return cards

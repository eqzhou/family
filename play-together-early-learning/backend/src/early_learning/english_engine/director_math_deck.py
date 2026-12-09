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
        "给玩偶准备点心（按数取物 1–5）",
        "One, two, three! Let's feed the hungry dinosaur!",
        "假装给{fav}准备点心，请弟弟去拿 **3 块积木或小勺子**排成一排，握着手指点一个数一个（1、2、3），最后问：‘一共有几个呀？’",
        "3–5 块积木、水果或安全餐勺",
        "strawberry",
        4,
    ),
    _MathCardTemplate(
        "counting",
        "count_1_5",
        "餐桌摆碗筷（一对一对应）",
        "One bowl for Mom, one bowl for Dad, one for you!",
        "晚饭前请弟弟当小帮手：家里有几个人就拿几把勺子，每只碗旁边正好放 **1 把勺子**，直观感受‘一样多、一个对一个’！",
        "家庭餐碗与儿童勺子",
        "cup",
        3,
    ),
    _MathCardTemplate(
        "counting",
        "count_1_5",
        "听拍手跳一跳（听觉点数）",
        "Listen! Clap, clap, clap! Now jump three times!",
        "爸妈背过手慢速拍手 **2 下、3 下或 4 下**，请弟弟边听边数，然后像小青蛙一样跳出同样次数！训练耳朵与动作同步点数。",
        "客厅空地即可，无需道具",
        "frog",
        3,
    ),
    _MathCardTemplate(
        "counting",
        "toddler_feed",
        "袜子好朋友找配对（2 个一组）",
        "Find the matching pair! One, two socks!",
        "拿出 3–4 双洗好的袜子打乱堆在床上，请弟弟把花色相同的两只配成一对，数一数一共有几双好朋友。",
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
        "地上放两个盆或坐垫，让弟弟把客厅里的红色小玩具送进左篮，蓝色/黄色玩具送进右篮，建立最初的集合分类思维。",
        "两个小收纳篮 + 6–8 件彩色玩具",
        "color_red",
        4,
    ),
    _MathCardTemplate(
        "sorting",
        "toddler_sort",
        "能吃 vs 不能吃（按功能分类）",
        "Can we eat it? Yummy food vs fun toys!",
        "桌上混放 3 样水果/零食和 3 件小玩具，请弟弟当分拣员，把‘可以吃的’放盘子，‘用来玩的’放盒子里。",
        "水果/饼干与小玩具各 3 件",
        "apple",
        3,
    ),
    _MathCardTemplate(
        "sorting",
        "toddler_sort",
        "软绵绵 vs 硬邦邦（触觉分类）",
        "Touch it! Soft or hard? Let's sort!",
        "闭眼或伸手摸一摸毛绒玩偶、抱枕、积木、不锈钢勺子，把‘软软的’和‘硬硬的’分成两堆。",
        "毛绒玩具、抱枕、木积木、勺子",
        "bear",
        3,
    ),
    _MathCardTemplate(
        "sorting",
        "toddler_sort",
        "有轮子 vs 没轮子（特征分类）",
        "Does it have wheels? Vroom vroom!",
        "请弟弟把玩具箱里‘有轮子会跑的’小车排一队，‘没轮子的’积木或玩偶排另一队，再数哪一队更长！",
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
        "爸爸和弟弟各搭一座积木塔，先目测猜‘谁的更高’，再把两座塔并排靠在一起对齐底部验证！",
        "积木或纸杯若干",
        "box",
        4,
    ),
    _MathCardTemplate(
        "measure",
        "toddler_size",
        "大小碗套娃排队（大小排序）",
        "Small, medium, big! Put them in order!",
        "找 3 个大小明显不同的碗或杯子，请弟弟先挑出‘最大的’、再找‘最小的’，按从小到大排成一排或叠进套娃。",
        "3–4 个不同大小的塑料碗或杯子",
        "duck",
        3,
    ),
    _MathCardTemplate(
        "measure",
        "toddler_size",
        "洗澡倒水实验室（容量直觉）",
        "Pour, pour, pour! Which cup holds MORE water?",
        "洗澡或洗手池边准备一大一小两个安全塑料杯，让弟弟把小杯装满水倒进大杯，亲眼看到‘大杯还没满，大杯装得更多’！",
        "一大一小两个塑料水杯",
        "fish",
        4,
    ),
    _MathCardTemplate(
        "measure",
        "toddler_size",
        "小手天平掂轻重（重量直觉）",
        "Heavy or light? Feel with both hands!",
        "让弟弟左手托一个大苹果、右手托一块海绵或纸巾，闭眼掂一掂感受哪边手往下沉（更重）、哪边轻飘飘！",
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
        "牵着弟弟在客厅巡逻：指一指时钟、碗口、车轮都是‘圆圆的圆形’；绘本、桌面、靠垫都是‘方方的正方形’！",
        "家中日常物品即可",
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
        "左边放 **4 块积木**，右边放 **2 块积木**，先猜哪边多，再教弟弟把两边积木一对一并排对齐，一眼看到多出来的 2 块！",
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
        "用家里物品摆出 **‘大勺、小勺、大勺、小勺’**（或红积木、蓝积木交替），指着最后空位问弟弟：‘下一个轮到谁上车啦？’",
        "大小勺子各 3 把，或两种颜色积木",
        "bus",
        3,
    ),
    _MathCardTemplate(
        "pattern",
        "pattern_ab",
        "身体节奏律动（拍腿—拍手规律）",
        "Tap knees, clap hands! Tap knees, clap hands!",
        "爸妈带弟弟做‘拍拍腿 → 拍拍手 → 拍拍腿 → 拍拍手’的 AB 身体规律操，突然停住问他：‘下一步该拍哪里啦？’",
        "无需道具，客厅或床边即可",
        "clap",
        3,
    ),
    _MathCardTemplate(
        "pattern",
        "toddler_size",
        "铅笔蜡笔比长短（对齐一端！）",
        "Line them up! Which crayon is longer?",
        "拿一长一短两支蜡笔或吸管，故意错开摆放问哪根长，再教弟弟把**底部对齐**看顶端——从小建立测量对齐意识！",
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

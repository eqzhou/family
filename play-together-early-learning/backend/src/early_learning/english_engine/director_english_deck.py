"""18 rotating zero-screen living-room English TPR, daily routine & chant cards for 3.5yo brother."""

from __future__ import annotations

import random
import uuid

from early_learning.english_engine.director_cards import DirectorCard
from early_learning.english_engine.vocabulary import select_i_plus_one_words

# Each tuple: (category_tag, skill_id, title_zh, spoken_en, parent_script_zh, props_zh, icon_key, mins)
_LIVING_ROOM_ENGLISH_DECK: tuple[tuple[str, str, str, str, str, str, str, int], ...] = (
    # 1. 起床穿衣与洗漱 (Wake up & Daily Routine)
    (
        "routine",
        "living_room_en_wakeup",
        "伸懒腰叫醒小身体（Wake Up）",
        "Good morning! Stretch up high! Touch your toes! Wake up, sleepy bear!",
        "早上起床或午睡醒来时点播放，带弟弟一起高高举起双手伸懒腰、再弯腰摸脚尖，全程做动作不翻译。",
        "床上或客厅垫子，弟弟零看屏",
        "sun",
        3,
    ),
    (
        "routine",
        "living_room_en_brush",
        "刷牙洗脸韵律歌（Brush & Wash）",
        "Brush, brush, brush your teeth! Up and down! Wash, wash, wash your hands!",
        "洗漱时跟着语音节奏一起假装或真实刷牙、搓小手，每做完一个动作开心击掌喊 Yay!",
        "牙刷、小毛巾或徒手模仿",
        "hands",
        3,
    ),
    (
        "routine",
        "living_room_en_hat",
        "神奇穿戴魔术师（Put On）",
        "Put on your hat! Put on your shoes! Ready, set, let's go!",
        "出门前拿帽子或鞋子当道具，每听到 Put on 就让弟弟自己戴上或举起来，建立指令与动作直连。",
        "一顶帽子或弟弟的小鞋子",
        "hat",
        3,
    ),
    # 2. 餐桌水果与美食 (Yummy Table Talk)
    (
        "food",
        "living_room_en_fruit",
        "水果篮点名品尝会（Yummy Fruit）",
        "Mmm, yummy! I like red apple! I like yellow banana! Take a big bite, chomp chomp!",
        "吃水果时放语音，爸妈边啃边夸张做 chomp chomp（啊呜）动作，让弟弟递水果给你并听英文夸奖。",
        "家里的苹果、香蕉或玩具水果",
        "apple",
        4,
    ),
    (
        "food",
        "living_room_en_milk",
        "小小干杯茶话会（Drink Milk）",
        "Pour the milk! Clink our cups! Drink, drink, drink! Ahh, yummy milk!",
        "喝牛奶或喝水时和弟弟碰杯（Clink!），模仿倒水、碰杯、大口喝完发出的 Ahh 满足声。",
        "两个小水杯",
        "milk",
        3,
    ),
    (
        "food",
        "living_room_en_more",
        "礼貌小馋猫（Please & More）",
        "One strawberry, please! More, more, please! Thank you! You are welcome!",
        "发小零食或积木果子时一颗一颗给，示范笑着摊手说 please / thank you，不强迫开口，弟弟递手就欢呼。",
        "小草莓、蓝莓或小饼干",
        "strawberry",
        3,
    ),
    # 3. 动物模仿 TPR 全身律动操 (Animal Action TPR)
    (
        "tpr",
        "living_room_en_frog",
        "绿青蛙蹲跳大冒险（Jump like a Frog）",
        "Let's jump like a green frog! One, two, three, JUMP! Ribbit, ribbit!",
        "爸妈先示范蹲成小青蛙，听到 JUMP 时一起高高跳起来，连跳 3 轮，笑声越多记忆越深！",
        "客厅安全空地",
        "frog",
        3,
    ),
    (
        "tpr",
        "living_room_en_bear",
        "大棕熊咚咚散步（Stomp & Sleep）",
        "Walk like a big brown bear! Stomp, stomp, stomp! Shhh... go to sleep!",
        "和弟弟一起像大熊重重踩地板，听到 Shhh... sleep 时立刻躺地毯假装打呼噜，再突然弹起！",
        "客厅地毯或空地",
        "bear",
        3,
    ),
    (
        "tpr",
        "living_room_en_bird",
        "小鸟飞呀飞与定格木头人（Fly & Stop）",
        "Flap your wings! Fly like a little bird! Fast, fast, fast... and STOP!",
        "张开双臂在客厅转圈“飞”，一听到 STOP! 马上摆个搞笑姿势冻住不动，练瞬间听觉反应！",
        "客厅空地",
        "bird",
        3,
    ),
    # 4. 客厅颜色与寻宝 (Color & Object Hunt)
    (
        "hunt",
        "living_room_en_red_blue",
        "红蓝侦探客厅寻宝（Find Red & Blue）",
        "I spy something RED! Run and touch RED! Now find something BLUE!",
        "牵着弟弟在客厅跑着找任意红色和蓝色物品，摸到就击掌喊 Yes, RED! 全程零中文翻译。",
        "客厅里常见的红蓝玩具、绘本或抱枕",
        "color_red",
        4,
    ),
    (
        "hunt",
        "living_room_en_box",
        "玩具藏猫猫（In & On the Box）",
        "Where is the little duck? Put it IN the box! Now put it ON the box!",
        "拿一个纸盒和小玩具，跟着口令把玩具放进盒子里（IN）或放到盒子顶上（ON），边做边笑。",
        "一个收纳盒 + 1 只玩具小鸭或小熊",
        "box",
        4,
    ),
    (
        "hunt",
        "living_room_en_body",
        "摸摸小鼻子拍拍手（Body Touch）",
        "Touch your nose! Wiggle your nose! Clap your hands! One, two, three!",
        "面对面坐着玩镜像模仿：爸妈指自己鼻子、拍手、转圈，弟弟跟着指对就贴贴额头表扬！",
        "无需道具",
        "nose",
        3,
    ),
    # 5. 节奏拍手短歌谣 (Rhythm Chants & Fingerplay)
    (
        "chant",
        "living_room_en_clap_chant",
        "节拍拍手歌谣（Clap & Spin Chant）",
        "Clap, clap, clap your hands! Spin, spin, spin around! Jump up high and touch the sky!",
        "按节拍打拍子放语音，边拍手边原地转圈、再向上够天空，重复 2 遍就能形成强烈英语韵律感。",
        "客厅空地",
        "clap",
        3,
    ),
    (
        "chant",
        "living_room_en_duck_chant",
        "五只小黄鸭手指谣（Little Ducks）",
        "One yellow duck, two yellow ducks! Quack, quack, quack! Swimming in the pond!",
        "伸出手指一根一根数小黄鸭，嘴里一起模仿鸭子叫 quack quack，用手划水游泳动作！",
        "伸出小手即可（也可洗澡时配小黄鸭）",
        "duck",
        3,
    ),
    (
        "chant",
        "living_room_en_bus_chant",
        "嘀嘀小巴士转轮子（Bus & Car）",
        "Beep, beep! Here comes the yellow bus! Roll your hands round and round! Stop at the red light!",
        "双拳在胸前咕噜噜绕圈当车轮，大喊 Beep beep 按喇叭，遇到红灯立刻刹车停住！",
        "玩具小汽车或双手比方向盘",
        "bus",
        3,
    ),
    # 6. 睡前安抚与晚安仪式 (Cozy Bedtime Routine)
    (
        "bedtime",
        "living_room_en_star",
        "晚安小星星手指谣（Twinkle Star）",
        "Look up! Little yellow star! Open and shut your hands! Twinkle, twinkle, little star!",
        "睡前关大灯留小夜灯，和弟弟躺着一起张合小手一闪一闪模仿小星星，语速放慢极度安抚。",
        "卧室床铺 + 小夜灯",
        "star",
        3,
    ),
    (
        "bedtime",
        "living_room_en_goodnight",
        "给玩具道晚安（Goodnight Friends）",
        "Goodnight, little rabbit! Goodnight, cute cat! Hug your bear and close your eyes!",
        "睡前仪式：抱着床头小玩偶挨个亲一亲说 Goodnight，把英语融入每天最温暖的睡前时刻。",
        "弟弟床头的 1–2 个毛绒玩偶",
        "sleep",
        3,
    ),
    (
        "bedtime",
        "living_room_en_cat_pet",
        "轻轻摸摸小猫咪（Gentle & Soft）",
        "Soft, soft kitty cat! Pet the cat gently... meow, meow! Sweet dreams!",
        "用轻柔的语气边放语音边轻轻抚摸弟弟背脊或小毛绒猫，帮弟弟平静下来进入睡眠。",
        "毛绒小猫或小被子",
        "cat",
        3,
    ),
)


def sample_living_room_english_cards(
    *,
    known_word_ids: set[str] | None = None,
    interests: list[str] | None = None,
    count: int = 3,
    seed: int | None = None,
) -> list[DirectorCard]:
    """Sample diverse zero-screen living-room English cards across distinct daily categories."""
    rng = random.Random(seed)
    by_cat: dict[str, list[tuple[str, str, str, str, str, str, str, int]]] = {}
    for entry in _LIVING_ROOM_ENGLISH_DECK:
        by_cat.setdefault(entry[0], []).append(entry)

    cats = list(by_cat.keys())
    rng.shuffle(cats)
    chosen_cats = cats[: min(count, len(cats))]

    # Gently weave one i+1 vocabulary spotlight note into the 2nd card if available
    spotlight = select_i_plus_one_words(known_word_ids or set(), stage="E0", count=3, seed=seed)
    focus_word = spotlight.target_words[0] if spotlight.target_words else None
    interest_hint = f"（可顺手带上弟弟喜欢的{interests[0]}一起玩）" if interests else ""

    cards: list[DirectorCard] = []
    for idx, cat in enumerate(chosen_cats):
        _, skill_id, title_zh, spoken_en, script_zh, props_zh, icon_key, mins = rng.choice(
            by_cat[cat]
        )
        extra_tip = ""
        if idx == 1 and focus_word is not None:
            extra_tip = f" 今日顺口高频词：{focus_word.word}。"
        cards.append(
            DirectorCard(
                card_id=f"dir-en-{uuid.uuid4().hex[:6]}",
                domain="english",
                skill_id=skill_id,
                title_zh=title_zh,
                spoken_english_cue=spoken_en,
                parent_script_zh=f"{script_zh}{interest_hint}{extra_tip}",
                props_needed_zh=props_zh,
                icon_key=icon_key,
                duration_minutes=mins,
            )
        )
    return cards

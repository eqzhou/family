"""Three-act playbills for the AI Forest Mini-Theater (森林小剧场)."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field
from qinzi_hub.gateway.tts_styles import ALLOWED_TTS_VOICES

StageTheme = Literal["meadow", "pond", "sunset", "magic", "ocean", "night", "picnic", "road"]
TheaterCategory = Literal["生活日常", "动物派对", "奇幻冒险", "睡前晚安"]
TheaterVoiceStyle = Literal["theater_warm", "theater_lively", "theater_bedtime"]
__all__ = [
    "ALLOWED_TTS_VOICES",
    "ROLEPLAY_SCENARIOS",
    "SCENARIOS_BY_ID",
    "RoleplayQuickReply",
    "RoleplayScenario",
    "StageTheme",
    "TheaterAct",
    "TheaterCategory",
    "TheaterVoiceStyle",
]


class RoleplayQuickReply(BaseModel):
    """A spoken reply with a picture chip and a matching stage prop."""

    id: str
    label_en: str
    icon_key: str
    color_hex: str = "#F59E0B"
    prop_icon: str = ""

    def model_post_init(self, _context: object) -> None:
        if not self.prop_icon:
            self.prop_icon = self.icon_key


class TheaterAct(BaseModel):
    """One small, achievable step in a three-act adventure."""

    act_number: int = Field(ge=1, le=3)
    act_title_zh: str
    stage_cue_zh: str
    prompt_en: str
    parent_hint_zh: str
    quick_replies: list[RoleplayQuickReply] = Field(min_length=4, max_length=4)
    co_star_cue_en: str = ""


class RoleplayScenario(BaseModel):
    """A complete show, including first-act aliases for existing clients."""

    id: str
    title_zh: str
    title_en: str
    category_tag: TheaterCategory = "生活日常"
    difficulty_stars: int = Field(default=1, ge=1, le=2)
    stage_theme: StageTheme = "meadow"
    host_name_zh: str
    host_name_en: str
    host_icon: str
    host_voice: str = "marin"
    co_star_name_zh: str = ""
    co_star_icon: str = ""
    co_star_voice: str = "cedar"
    tts_style: TheaterVoiceStyle = "theater_lively"
    setting_bg: str
    opening_line_en: str
    parent_hint_zh: str
    quick_replies: list[RoleplayQuickReply]
    acts: list[TheaterAct] = Field(min_length=3, max_length=3)
    finale_badge_zh: str
    finale_line_en: str


_ReplySpec = tuple[str, str, str]
_CastSpec = tuple[str, str, str, str]
_COLORS = {
    "apple": "#EF4444", "strawberry": "#E04F44", "banana": "#EAB308",
    "milk": "#60A5FA", "watermelon": "#10B981", "color_red": "#EF4444",
    "color_blue": "#3B82F6", "color_pink": "#EC4899", "color_yellow": "#EAB308",
    "color_green": "#10B981", "color_purple": "#A855F7", "star_blue": "#3B82F6",
}


def _act(number: int, title: str, cue: str, prompt: str, hint: str,
         replies: tuple[_ReplySpec, ...], cheer: str = "") -> TheaterAct:
    return TheaterAct(
        act_number=number, act_title_zh=title, stage_cue_zh=cue, prompt_en=prompt,
        parent_hint_zh=hint, co_star_cue_en=cheer,
        quick_replies=[RoleplayQuickReply(
            id=key, label_en=label, icon_key=icon, color_hex=_COLORS.get(icon, "#F59E0B"),
        ) for key, label, icon in replies],
    )


def _show(key: str, title: str, english: str, category: TheaterCategory, theme: StageTheme,
          host: _CastSpec, friend: _CastSpec, bg: str, badge: str, finale: str,
          acts: list[TheaterAct], stars: int = 1,
          tts_style: TheaterVoiceStyle = "theater_lively") -> RoleplayScenario:
    first = acts[0]
    return RoleplayScenario(
        id=key, title_zh=title, title_en=english, category_tag=category, stage_theme=theme,
        difficulty_stars=stars, host_name_zh=host[0], host_name_en=host[1],
        host_icon=host[2], host_voice=host[3], co_star_name_zh=friend[0],
        co_star_icon=friend[2], co_star_voice=friend[3], tts_style=tts_style, setting_bg=bg,
        opening_line_en=first.prompt_en, parent_hint_zh=first.parent_hint_zh,
        quick_replies=first.quick_replies, acts=acts, finale_badge_zh=badge, finale_line_en=finale,
    )


ROLEPLAY_SCENARIOS: tuple[RoleplayScenario, ...] = (
    _show("fruit_shop", "森林水果小店", "Forest Fruit Shop", "生活日常", "sunset",
          ("店长小棕熊", "Benny", "bear", "cedar"), ("小猫收银员", "Mimi", "cat", "marin"),
          "#FFF8F0", "水果店VIP小顾客", "Thank you, little shopper! Your family will love these treats!", [
        _act(1, "挑选甜甜水果", "夕阳照进水果小店，四只果篮轻轻摇晃", "Welcome to my fruit shop! What fruit would you like?", "挑一个喜欢的水果，说出名称或点图片，加上please更有礼貌。", (
            ("red_apple", "A red apple, please!", "apple"),
            ("yellow_banana", "A yellow banana, please!", "banana"),
            ("sweet_strawberry", "Two strawberries, please!", "strawberry"),
            ("watermelon", "Watermelon, please!", "watermelon"),
        )),
        _act(2, "给家人带一份", "小猫推来点心车，家人的小杯排成一行", "What yummy treat shall we bring home for your family?", "给家人挑饮品或点心，试试For my family。", (
            ("family_milk", "Milk for my family!", "milk"),
            ("family_egg", "An egg for my family!", "egg"),
            ("family_berries", "Strawberries for my family!", "strawberry"),
            ("family_banana", "A banana for my family!", "banana"),
        ), "Yummy! Your family will be happy!"),
        _act(3, "礼貌结账回家", "小熊系好礼物袋，收银台亮起暖暖小灯", "Your bag is ready! What would you like to say?", "用一句礼貌话完成购物，可以感谢、夸赞或道别。", (
            ("thank_you", "Thank you, Benny!", "bear"),
            ("please_bag", "My bag, please!", "box"),
            ("love_shop", "I love your shop!", "apple"),
            ("goodbye", "Goodbye, friends!", "hands"),
        ), "You are a lovely little shopper!"),
    ], tts_style="theater_warm"),
    _show("park_friends", "阳光公园交朋友", "Sunny Park Friends", "生活日常", "meadow",
          ("长耳小兔子", "Rosie", "rabbit", "marin"), ("小狗伙伴", "Pip", "dog", "cedar"),
          "#F2FBF6", "阳光公园好朋友", "Hooray! Playing and sharing with you makes our park happy!", [
        _act(1, "一起动起来", "阳光洒在软软草地，小兔向你挥手邀请", "Hello, friend! What shall we play in the park?", "选一个动作邀请伙伴，边说Let's边做动作也可以。", (
            ("jump", "Let's jump!", "jump"),
            ("run", "Let's run!", "run"),
            ("clap", "Let's clap hands!", "clap"),
            ("kite", "Let's fly a kite!", "kite"),
        )),
        _act(2, "小狗也想加入", "小狗抱着玩具跑来，树下铺开彩色坐垫", "Pip wants to join! What can we share with our new friend?", "邀请新朋友一起分享，选玩具、饮品或座位。", (
            ("share_kite", "Here is my kite!", "kite"),
            ("share_car", "Here is my car!", "car"),
            ("share_milk", "Have some milk!", "milk"),
            ("sit_here", "Sit here, Pip!", "dog"),
        ), "Sharing makes me so happy!"),
        _act(3, "约好下次再见", "风筝慢慢落回草地，朋友们站成小圆圈", "We had fun! What shall we say before we go home?", "选择一句友好的结束语，给今天的游戏画个圆。", (
            ("thank_play", "Thank you for playing!", "hands"),
            ("see_tomorrow", "See you tomorrow!", "sun"),
            ("goodbye_rosie", "Goodbye, Rosie!", "rabbit"),
            ("my_friend", "You are my friend!", "dog"),
        ), "Hooray for our new friend!"),
    ]),
    _show("animal_parade", "池塘动物点名会", "Pond Animal Parade", "动物派对", "pond",
          ("小黄鸭队长", "Daisy", "duck", "coral"), ("青蛙鼓手", "Freddie", "frog", "verse"),
          "#F2F8FE", "池塘巡游小队长", "Quack, hooray! You helped every animal shine in our parade!", [
        _act(1, "找到巡游伙伴", "池塘边升起小旗，荷叶后探出可爱脑袋", "Quack, quack! Which animal do you see by the pond?", "看图找到动物，用I see介绍巡游伙伴。", (
            ("frog", "I see a green frog!", "frog"),
            ("cat", "I see a little cat!", "cat"),
            ("fish", "I see a blue fish!", "fish"),
            ("lion", "I see a happy lion!", "lion"),
        )),
        _act(2, "给队伍打节拍", "青蛙敲响荷叶小鼓，动物排成弯弯长队", "Our parade needs a beat! What can our animal friends do?", "为动物队伍选动作，邀请大家一起做。", (
            ("parade_jump", "Let's jump together!", "jump"),
            ("parade_clap", "Let's clap together!", "clap"),
            ("parade_spin", "Let's spin together!", "spin"),
            ("parade_stop", "Let's stop together!", "stop"),
        ), "Ribbit! What a wonderful beat!"),
        _act(3, "数数谢幕队员", "队伍走上荷叶舞台，小星星照亮每位队员", "Look at our parade! How many animal friends are here?", "用手指一起数，选择数量说出完整短句。", (
            ("one_friend", "One animal friend!", "num_1"),
            ("two_friends", "Two animal friends!", "num_2"),
            ("three_friends", "Three animal friends!", "num_3"),
            ("four_friends", "Four animal friends!", "num_4"),
        ), "One big cheer for everyone!"),
    ]),
    _show("rainbow_gifts", "彩虹神奇礼盒", "Rainbow Magic Box", "奇幻冒险", "magic",
          ("小橘猫魔术师", "Mimi", "cat", "marin"), ("狐狸魔法助手", "Felix", "fox", "sage"),
          "#FDF6FB", "彩虹礼物小魔法师", "Ta-da! Your kind words made the brightest magic of all!", [
        _act(1, "点亮彩虹颜色", "彩虹光落在魔法盒上，小猫轻轻举起魔杖", "Meow! What color shall we put in our magic box?", "选择喜欢的颜色，用I like说出心意。", (
            ("red", "I like red!", "color_red"),
            ("blue", "I like blue!", "color_blue"),
            ("pink", "I like pink!", "color_pink"),
            ("yellow", "I like yellow!", "color_yellow"),
        )),
        _act(2, "变出神奇礼物", "狐狸掀开闪亮盒盖，四件小礼物慢慢浮起", "The box is glowing! What gift would you like to make?", "颜色点亮后选择礼物，说A…please就能施魔法。", (
            ("gift_hat", "A magic hat, please!", "hat"),
            ("gift_car", "A little car, please!", "car"),
            ("gift_kite", "A rainbow kite, please!", "kite"),
            ("gift_star", "A shiny star, please!", "star"),
        ), "Wow! Your magic is sparkling!"),
        _act(3, "把惊喜送出去", "彩色礼物系好蝴蝶结，小伙伴围着你微笑", "Who shall we give a lovely rainbow gift to?", "选一位收礼物的伙伴，用For表达分享。", (
            ("for_cat", "For you, Mimi!", "cat"),
            ("for_fox", "For you, Felix!", "fox"),
            ("for_bear", "For my bear friend!", "bear"),
            ("for_rabbit", "For my rabbit friend!", "rabbit"),
        ), "Kindness is our favorite magic!"),
    ]),
    _show("dino_picnic", "恐龙草地野餐会", "Dino Picnic Party", "动物派对", "picnic",
          ("恐龙大厨", "Dodo", "dino", "cedar"), ("小鸭野餐员", "Daisy", "duck", "marin"),
          "#FFF9E8", "恐龙野餐分享家", "Roar, hooray! A picnic tastes better when we share with friends!", [
        _act(1, "装好野餐篮", "小恐龙铺开格子餐布，空空野餐篮等着你", "Roar! What shall we put in our picnic basket?", "选一样野餐食物，试着说Let's bring。", (
            ("bring_apple", "Let's bring an apple!", "apple"),
            ("bring_banana", "Let's bring a banana!", "banana"),
            ("bring_egg", "Let's bring an egg!", "egg"),
            ("bring_milk", "Let's bring some milk!", "milk"),
        )),
        _act(2, "帮忙摆好餐桌", "小鸭抱来餐具，树荫下的餐布轻轻展开", "Daisy needs help! What can you put on our picnic blanket?", "选择一件物品，边指边说Here is。", (
            ("set_cup", "Here is a cup!", "cup"),
            ("set_box", "Here is a box!", "box"),
            ("set_watermelon", "Here is a watermelon!", "watermelon"),
            ("set_berries", "Here are strawberries!", "strawberry"),
        ), "Quack! You are a great helper!"),
        _act(3, "邀请朋友开饭", "点心摆满小餐布，恐龙和小鸭期待地坐好", "Our picnic is ready! What would you like to offer our friends?", "把食物分享给伙伴，说Have some或Have a…。", (
            ("offer_milk", "Have some milk, Daisy!", "milk"),
            ("offer_apple", "Have an apple, Dodo!", "apple"),
            ("offer_berries", "Have some strawberries!", "strawberry"),
            ("offer_banana", "Have a banana!", "banana"),
        ), "Yum! Sharing tastes so good!"),
    ], tts_style="theater_warm"),
    _show("magic_bus", "魔法巴士出发啦", "Magic Bus Adventure", "奇幻冒险", "road",
          ("小狗司机", "Pip", "dog", "ballad"), ("斑马向导", "Ziggy", "zebra", "coral"),
          "#FFF5E8", "魔法巴士小向导", "Beep, beep! Thank you for taking us on a wonderful journey!", [
        _act(1, "选个神奇目的地", "星星巴士停在站台，小狗司机打开车门", "Beep, beep! Where shall our magic bus go today?", "选择目的地，说Let's go to…。", (
            ("to_pond", "Let's go to the pond!", "frog"),
            ("to_igloo", "Let's go to the igloo!", "igloo"),
            ("to_castle", "Let's go to the castle!", "queen"),
            ("to_picnic", "Let's go to the picnic!", "watermelon"),
        )),
        _act(2, "路上发现小惊喜", "巴士沿彩色道路前进，斑马指向明亮车窗", "Look out the window! What can you see on our trip?", "用I see介绍窗外的发现，指一指也可以。", (
            ("see_sun", "I see the sun!", "sun"),
            ("see_bird", "I see a bird!", "bird"),
            ("see_van", "I see a van!", "van"),
            ("see_umbrella", "I see an umbrella!", "umbrella"),
        ), "Wow! You spotted something wonderful!"),
        _act(3, "到站礼貌下车", "巴士稳稳停在终点，斑马举起到站小旗", "We are here! What shall we say as we leave the bus?", "感谢司机、向导，或说一句开心的到站话。", (
            ("thanks_driver", "Thank you, Pip!", "dog"),
            ("thanks_guide", "Thank you, Ziggy!", "zebra"),
            ("bye_bus", "Goodbye, magic bus!", "bus"),
            ("here_we_are", "Here we are!", "hands"),
        ), "Hooray! What a lovely trip!"),
    ], stars=2),
    _show("ocean_treasure", "海底星光寻宝记", "Ocean Treasure Hunt", "奇幻冒险", "ocean",
          ("章鱼船长", "Ollie", "octopus", "sage"), ("小鱼探险家", "Finn", "fish", "marin"),
          "#ECF9FF", "海底爱心寻宝家", "You found our treasure! The ocean shines brighter with a friend like you!", [
        _act(1, "认识海底伙伴", "蓝色泡泡托起小舞台，章鱼船长挥手欢迎", "Hello, explorer! Who shall we invite to find our ocean treasure?", "选一位伙伴，试着说Come with me。", (
            ("invite_fish", "Fish, come with me!", "fish"),
            ("invite_octopus", "Octopus, come with me!", "octopus"),
            ("invite_duck", "Duck, come with me!", "duck"),
            ("invite_frog", "Frog, come with me!", "frog"),
        )),
        _act(2, "寻找彩色线索", "小鱼游过珊瑚小路，四道彩光照向宝箱", "Finn found colorful clues! Which color can you see?", "选一条彩色线索，用I see说出颜色。", (
            ("clue_blue", "I see blue!", "color_blue"),
            ("clue_green", "I see green!", "color_green"),
            ("clue_purple", "I see purple!", "color_purple"),
            ("clue_pink", "I see pink!", "color_pink"),
        ), "Splash! You found a shiny clue!"),
        _act(3, "打开友谊宝箱", "宝箱缓缓打开，闪亮小礼物在海水中漂浮", "The treasure box is open! What treasure would you like to share?", "选一份宝物送给伙伴，试着说A…for you。", (
            ("share_star", "A star for you!", "star_blue"),
            ("share_crown", "A crown for you!", "trophy_crown"),
            ("share_hat", "A hat for you!", "hat"),
            ("share_box", "A gift box for you!", "box"),
        ), "Treasure is sweeter with friends!"),
    ], stars=2),
    _show("bedtime_castle", "星星城堡说晚安", "Starry Bedtime Castle", "睡前晚安", "night",
          ("温柔星星女王", "Luna", "queen", "marin"), ("抱抱小熊", "Benny", "bear", "cedar"),
          "#F1EEFF", "星星城堡晚安守护者", "Good night, little star. Sleep well and dream of our happy forest!", [
        _act(1, "挑个睡前小伙伴", "星光洒进安静城堡，女王轻轻拉开星星帘", "Welcome, little star. Who would you like beside you at bedtime?", "挑一位陪伴睡觉的朋友，轻声说名称就好。", (
            ("bedtime_bear", "My little bear, please!", "bear"),
            ("bedtime_rabbit", "My little rabbit, please!", "rabbit"),
            ("bedtime_cat", "My little cat, please!", "cat"),
            ("bedtime_dog", "My little dog, please!", "dog"),
        )),
        _act(2, "准备甜甜的梦", "小熊点亮床边星灯，柔软枕头排成一行", "Benny is getting sleepy. What would help us feel cozy?", "慢慢选一个睡前小习惯，用轻柔的声音表达。", (
            ("bedtime_story", "A story, please!", "studio_storybook"),
            ("bedtime_milk", "Warm milk, please!", "milk"),
            ("bedtime_hug", "A hug, please!", "bear"),
            ("bedtime_star", "A little star, please!", "star"),
        ), "Mmm, I feel warm and cozy!"),
        _act(3, "轻轻说声晚安", "城堡灯光慢慢变暗，窗外星星悄悄眨眼", "Our castle is quiet now. Who would you like to say good night to?", "选一位朋友说晚安，最后可以抱抱身边的家人。", (
            ("night_queen", "Good night, Luna!", "queen"),
            ("night_bear", "Good night, Benny!", "bear"),
            ("night_stars", "Good night, stars!", "star"),
            ("night_friends", "Good night, friends!", "hands"),
        ), "Sweet dreams, our little friend!"),
    ], tts_style="theater_bedtime"),
    _show("bedtime_moon_train", "月亮晚安小列车", "Moonlight Goodnight Train", "睡前晚安", "night",
          ("兔兔列车长", "Momo", "rabbit", "marin"), ("瞌睡小黄鸭", "Daisy", "duck", "coral"),
          "#EEF2FF", "月亮列车晚安小乘客", "Choo-choo, good night! Sweet dreams on our sleepy moon train!", [
        _act(1, "登上晚安车厢", "银色月光照亮站台，小兔轻轻拉响软软车铃", "All aboard the moon train! Who is riding with us tonight?", "选一位小伙伴一起上车，轻轻说名称就好。", (
            ("train_bear", "My bear is here!", "bear"),
            ("train_rabbit", "My rabbit is here!", "rabbit"),
            ("train_duck", "My duck is here!", "duck"),
            ("train_star", "A little star is here!", "star"),
        )),
        _act(2, "铺好云朵小被子", "车厢摇摇晃晃，小黄鸭递来温热牛奶和睡前绘本", "The moon train is rocking gently. What helps us feel sleepy?", "挑一个安静睡前仪式，放慢语速轻声说。", (
            ("train_milk", "Warm milk, please!", "milk"),
            ("train_story", "A bedtime story!", "studio_storybook"),
            ("train_sleep", "Time to close eyes!", "sleep"),
            ("train_bus", "A slow train ride!", "bus"),
        ), "Choo-choo, so soft and cozy!"),
        _act(3, "挥手向月亮道晚安", "列车开进云朵车站，窗外月亮温柔微笑", "Look out the window! Who shall we whisper good night to?", "轻声说一句晚安，盖好小被子准备入梦。", (
            ("bye_moon", "Good night, moon!", "queen"),
            ("bye_momo", "Good night, Momo!", "rabbit"),
            ("bye_daisy", "Good night, Daisy!", "duck"),
            ("bye_world", "Good night, sweet world!", "hands"),
        ), "Shhh... sweet dreamy night!"),
    ], tts_style="theater_bedtime"),
)

SCENARIOS_BY_ID: dict[str, RoleplayScenario] = {show.id: show for show in ROLEPLAY_SCENARIOS}

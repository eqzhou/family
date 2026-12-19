"""Role-swap transformation & custom 3-act playbill generator for Forest Theater."""

from __future__ import annotations

import re
from typing import Literal

from early_learning.english_engine.roleplay_catalog import (
    RoleplayQuickReply,
    RoleplayScenario,
    StageTheme,
    TheaterAct,
)

HeroKey = Literal["rabbit", "bear", "dino", "cat", "duck", "fox", "lion", "frog"]
GoalKey = Literal["picnic", "treasure", "party", "bedtime"]

_HERO_META: dict[HeroKey, tuple[str, str, str]] = {
    "rabbit": ("小兔", "Rosie", "marin"),
    "bear": ("小熊", "Benny", "cedar"),
    "dino": ("小恐龙", "Dodo", "cedar"),
    "cat": ("小橘猫", "Mimi", "marin"),
    "duck": ("小黄鸭", "Daisy", "coral"),
    "fox": ("小狐狸", "Felix", "sage"),
    "lion": ("小狮子", "Leo", "ballad"),
    "frog": ("小青蛙", "Freddie", "verse"),
}

_SETTING_META: dict[StageTheme, tuple[str, str, str]] = {
    "meadow": ("阳光草地", "sunny meadow", "#F2FBF6"),
    "pond": ("荷叶池塘", "happy pond", "#F2F8FE"),
    "sunset": ("夕阳小店", "cozy shop", "#FFF8F0"),
    "magic": ("彩虹魔法屋", "magic box house", "#FDF6FB"),
    "ocean": ("海底星光城", "sparkling ocean", "#ECF9FF"),
    "night": ("星空晚安堡", "starry castle", "#F1EEFF"),
    "picnic": ("花朵野餐垫", "flower picnic", "#FFF9E8"),
    "road": ("彩色公路站", "magic bus road", "#FFF5E8"),
}

_GOAL_META: dict[GoalKey, tuple[str, str, list[tuple[str, str, str]], list[tuple[str, str, str]]]] = {
    "picnic": (
        "分享野餐",
        "picnic",
        [("apple", "Bring an apple!", "apple"), ("banana", "Bring a banana!", "banana"), ("milk", "Bring warm milk!", "milk"), ("strawberry", "Bring strawberries!", "strawberry")],
        [("cup", "Here is a cup!", "cup"), ("box", "Open the picnic box!", "box"), ("watermelon", "Cut the watermelon!", "watermelon"), ("egg", "Share a yummy egg!", "egg")],
    ),
    "treasure": (
        "寻宝探险",
        "treasure",
        [("blue", "Look for blue!", "color_blue"), ("red", "Look for red!", "color_red"), ("yellow", "Look for yellow!", "color_yellow"), ("green", "Look for green!", "color_green")],
        [("star", "A shiny star!", "star"), ("crown", "A golden crown!", "trophy_crown"), ("kite", "A flying kite!", "kite"), ("hat", "A magic hat!", "hat")],
    ),
    "party": (
        "快乐派对",
        "party",
        [("jump", "Let's jump!", "jump"), ("clap", "Let's clap!", "clap"), ("spin", "Let's spin!", "spin"), ("run", "Let's run!", "run")],
        [("num_1", "One happy cheer!", "num_1"), ("num_2", "Two big cheers!", "num_2"), ("num_3", "Three super cheers!", "num_3"), ("star", "Stars for friends!", "star")],
    ),
    "bedtime": (
        "晚安道梦",
        "bedtime",
        [("star", "Count the stars!", "star"), ("milk", "Drink warm milk!", "milk"), ("story", "Read a story!", "studio_storybook"), ("hug", "Give a warm hug!", "bear")],
        [("sleep", "Go to sleep!", "sleep"), ("queen", "Good night, moon!", "queen"), ("hands", "Wave good night!", "hands"), ("sun", "See you tomorrow!", "sun")],
    ),
}

_SAFE_ID_RE = re.compile(r"[^a-z0-9_]+")


def build_custom_scenario(
    *,
    hero_icon: HeroKey,
    setting_theme: StageTheme,
    goal_key: GoalKey,
    hero_title_zh: str = "",
) -> RoleplayScenario:
    """Create a deterministic, illustration-safe 3-act custom theater show."""
    hero_zh, hero_en, hero_voice = _HERO_META[hero_icon]
    setting_zh, setting_en, bg = _SETTING_META[setting_theme]
    goal_zh, goal_en, act1_items, act2_items = _GOAL_META[goal_key]
    co_icon: HeroKey = "cat" if hero_icon != "cat" else "rabbit"
    co_zh, _co_en, co_voice = _HERO_META[co_icon]
    label_zh = hero_title_zh.strip()[:8] or hero_zh
    raw_id = f"custom_{hero_icon}_{setting_theme}_{goal_key}"
    show_id = _SAFE_ID_RE.sub("_", raw_id)
    is_bedtime = goal_key == "bedtime" or setting_theme == "night"

    act1 = TheaterAct(
        act_number=1,
        act_title_zh=f"{setting_zh}开场",
        stage_cue_zh=f"{label_zh}来到{setting_zh}，大幕轻轻拉开！",
        prompt_en=f"Hello! I am {hero_en} in the {setting_en}. Ready for our {goal_en}?",
        parent_hint_zh="点一张卡片或直接开口选出第一幕主角道具吧！",
        quick_replies=[RoleplayQuickReply(id=k, label_en=lbl, icon_key=ic) for k, lbl, ic in act1_items],
    )
    act2 = TheaterAct(
        act_number=2,
        act_title_zh=f"一起{goal_zh}",
        stage_cue_zh=f"{co_zh}带着惊喜道具跑上舞台！",
        prompt_en=f"Yay! What special surprise shall we add for our {goal_en}?",
        parent_hint_zh="把新的道具加入剧情，鼓励孩子说完整短句。",
        co_star_cue_en=f"Hooray for our {goal_en}!",
        quick_replies=[RoleplayQuickReply(id=k, label_en=lbl, icon_key=ic) for k, lbl, ic in act2_items],
    )
    act3 = TheaterAct(
        act_number=3,
        act_title_zh="暖心大谢幕",
        stage_cue_zh="舞台灯亮成金色，伙伴们准备谢幕啦！",
        prompt_en=f"We did it! What would you like to say to {hero_en}?",
        parent_hint_zh="说声谢谢、我喜欢或晚安，就能领到定制剧场勋章！",
        co_star_cue_en="Bravo, best friend!",
        quick_replies=[
            RoleplayQuickReply(id="thanks", label_en=f"Thank you, {hero_en}!", icon_key=hero_icon),
            RoleplayQuickReply(id="love_it", label_en="I love this show!", icon_key="star"),
            RoleplayQuickReply(id="fun_day", label_en="That was so fun!", icon_key="clap"),
            RoleplayQuickReply(id="good_bye", label_en="Good night, stars!" if is_bedtime else "See you soon!", icon_key="hands"),
        ],
    )
    return RoleplayScenario(
        id=show_id,
        title_zh=f"{label_zh}·{setting_zh}{goal_zh}",
        title_en=f"{hero_en}'s {setting_en.title()} {goal_en.title()}",
        category_tag="睡前晚安" if is_bedtime else "奇幻冒险",
        difficulty_stars=1,
        stage_theme=setting_theme,
        host_name_zh=label_zh,
        host_name_en=hero_en,
        host_icon=hero_icon,
        host_voice=hero_voice,
        co_star_name_zh=co_zh,
        co_star_icon=co_icon,
        co_star_voice=co_voice,
        tts_style="theater_bedtime" if is_bedtime else "theater_lively",
        setting_bg=bg,
        opening_line_en=act1.prompt_en,
        parent_hint_zh=act1.parent_hint_zh,
        quick_replies=act1.quick_replies,
        acts=[act1, act2, act3],
        finale_badge_zh=f"{label_zh}定制小导演",
        finale_line_en=f"Good night from {hero_en} and friends!" if is_bedtime else f"Bravo! You made {hero_en}'s {goal_en} shine!",
    )


def build_role_swap_act_prompts(scenario: RoleplayScenario, act_number: int) -> tuple[str, list[RoleplayQuickReply]]:
    """Return inverted host/guest quick prompts when the child plays Shopkeeper / Conductor."""
    clamped = max(1, min(3, act_number))
    act = scenario.acts[clamped - 1]
    if clamped == 1:
        replies = [
            RoleplayQuickReply(id="sw_welcome", label_en="Welcome, my friend!", icon_key="hands"),
            RoleplayQuickReply(id="sw_what", label_en="What would you like?", icon_key=act.quick_replies[0].icon_key),
            RoleplayQuickReply(id="sw_come", label_en="Come and look here!", icon_key=act.quick_replies[1].icon_key),
            RoleplayQuickReply(id="sw_ready", label_en="Ready? Let's start!", icon_key="star"),
        ]
        prompt = f"Hi! You are the boss of {scenario.title_en}! Say hello to me!"
    elif clamped == 2:
        replies = [
            RoleplayQuickReply(id="sw_here", label_en="Here you go!", icon_key=act.quick_replies[0].icon_key),
            RoleplayQuickReply(id="sw_pick", label_en=f"Try this, {scenario.host_name_en}!", icon_key=act.quick_replies[1].icon_key),
            RoleplayQuickReply(id="sw_more", label_en="Do you want more?", icon_key=act.quick_replies[2].icon_key),
            RoleplayQuickReply(id="sw_great", label_en="Good choice, friend!", icon_key="clap"),
        ]
        prompt = "Ooh, I want to pick something fun! What do you have for me?"
    else:
        replies = [
            RoleplayQuickReply(id="sw_thanks", label_en="Thank you for coming!", icon_key="hands"),
            RoleplayQuickReply(id="sw_bye", label_en="See you next time!", icon_key="sun"),
            RoleplayQuickReply(id="sw_gift", label_en="A gift for you!", icon_key="box"),
            RoleplayQuickReply(id="sw_hug", label_en="You are my best guest!", icon_key=scenario.host_icon),
        ]
        prompt = "Thank you so much! I am ready to go home now!"
    return prompt, replies

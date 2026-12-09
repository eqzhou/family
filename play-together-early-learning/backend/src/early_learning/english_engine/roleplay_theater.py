"""AI Forest Mini-Theater: zero-pressure English roleplay with warm Recasting expansion."""

from __future__ import annotations

import re

from pydantic import BaseModel, Field
from qinzi_hub.gateway.llm_gateway import LLMGateway
from qinzi_hub.safety.guardrails import sanitize_tutor_hint


class RoleplayQuickReply(BaseModel):
    """Picture-assisted reply chip so shy learners can respond without speaking pressure."""

    id: str
    label_en: str
    icon_key: str
    color_hex: str = "#F59E0B"


class RoleplayScenario(BaseModel):
    """Daily-life interactive English roleplay scene for a 6-year-old beginner."""

    id: str
    title_zh: str
    title_en: str
    host_name_zh: str
    host_icon: str
    setting_bg: str
    opening_line_en: str
    parent_hint_zh: str
    quick_replies: list[RoleplayQuickReply] = Field(default_factory=list)


class RoleplayTurnResponse(BaseModel):
    """Warm, encouraging AI Recasting reply (never scolds, gently expands to full sentence)."""

    reply_en: str
    recast_sentence_en: str
    praise_zh: str
    next_prompt_en: str


class _RecastSchema(BaseModel):
    reply_en: str
    recast_sentence_en: str
    praise_zh: str
    next_prompt_en: str


ROLEPLAY_SCENARIOS: tuple[RoleplayScenario, ...] = (
    RoleplayScenario(
        id="fruit_shop",
        title_zh="森林水果小店",
        title_en="Forest Fruit Shop",
        host_name_zh="店长小棕熊",
        host_icon="bear",
        setting_bg="#FFF8F0",
        opening_line_en="Hello, my friend! Welcome to my fruit shop! What yummy fruit do you want?",
        parent_hint_zh="小熊在问想买什么水果（可以说或点选：red apple / yellow banana / strawberry / milk）",
        quick_replies=[
            RoleplayQuickReply(
                id="red_apple", label_en="A red apple, please!", icon_key="apple", color_hex="#EF4444"
            ),
            RoleplayQuickReply(
                id="yellow_banana",
                label_en="A yellow banana, please!",
                icon_key="banana",
                color_hex="#FACC15",
            ),
            RoleplayQuickReply(
                id="sweet_strawberry",
                label_en="Two strawberries, please!",
                icon_key="strawberry",
                color_hex="#E04F44",
            ),
            RoleplayQuickReply(
                id="warm_milk", label_en="Milk, please!", icon_key="milk", color_hex="#60A5FA"
            ),
        ],
    ),
    RoleplayScenario(
        id="park_friends",
        title_zh="阳光公园交朋友",
        title_en="Sunny Park Friends",
        host_name_zh="长耳小兔子",
        host_icon="rabbit",
        setting_bg="#F2FBF6",
        opening_line_en="Hi! Nice to meet you! Let's play in the park! What can we do together?",
        parent_hint_zh="小兔子邀请一起在公园玩（可以说或点选：jump / run / clap / fly a kite）",
        quick_replies=[
            RoleplayQuickReply(id="jump", label_en="Let's jump!", icon_key="jump", color_hex="#10B981"),
            RoleplayQuickReply(id="run", label_en="Let's run!", icon_key="run", color_hex="#3B82F6"),
            RoleplayQuickReply(
                id="clap", label_en="Let's clap hands!", icon_key="clap", color_hex="#F59E0B"
            ),
            RoleplayQuickReply(
                id="kite", label_en="Let's fly a kite!", icon_key="kite", color_hex="#EC4899"
            ),
        ],
    ),
    RoleplayScenario(
        id="animal_parade",
        title_zh="池塘动物点名会",
        title_en="Pond Animal Parade",
        host_name_zh="小黄鸭队长",
        host_icon="duck",
        setting_bg="#F2F8FE",
        opening_line_en="Quack, quack! Look around the sunny pond! Which cute animal do you see?",
        parent_hint_zh="小黄鸭问你在池塘边看到了哪只动物（可以说或点选：green frog / cute cat / lion / zebra）",
        quick_replies=[
            RoleplayQuickReply(
                id="frog", label_en="I see a green frog!", icon_key="frog", color_hex="#10B981"
            ),
            RoleplayQuickReply(
                id="cat", label_en="I see a little cat!", icon_key="cat", color_hex="#F59E0B"
            ),
            RoleplayQuickReply(
                id="fish", label_en="I see a blue fish!", icon_key="fish", color_hex="#0EA5E9"
            ),
            RoleplayQuickReply(
                id="lion", label_en="I see a happy lion!", icon_key="lion", color_hex="#D97706"
            ),
        ],
    ),
    RoleplayScenario(
        id="rainbow_gifts",
        title_zh="彩虹神奇礼盒",
        title_en="Rainbow Magic Box",
        host_name_zh="小橘猫魔术师",
        host_icon="cat",
        setting_bg="#FDF6FB",
        opening_line_en="Meow! I have a magic box for you! What color do you like best today?",
        parent_hint_zh="小猫问今天最喜欢什么颜色（可以说或点选：red / blue / pink / yellow）",
        quick_replies=[
            RoleplayQuickReply(
                id="red", label_en="I like red!", icon_key="color_red", color_hex="#EF4444"
            ),
            RoleplayQuickReply(
                id="blue", label_en="I like blue!", icon_key="color_blue", color_hex="#3B82F6"
            ),
            RoleplayQuickReply(
                id="pink", label_en="I like pink!", icon_key="color_pink", color_hex="#EC4899"
            ),
            RoleplayQuickReply(
                id="yellow", label_en="I like yellow!", icon_key="color_yellow", color_hex="#F59E0B"
            ),
        ],
    ),
)

SCENARIOS_BY_ID: dict[str, RoleplayScenario] = {s.id: s for s in ROLEPLAY_SCENARIOS}


def _build_offline_recast(scenario: RoleplayScenario, child_utterance: str) -> RoleplayTurnResponse:
    cleaned = child_utterance.strip().rstrip(".!?") or "a happy friend"
    low = cleaned.lower()
    if scenario.id == "fruit_shop":
        core = re.sub(r",?\s*please$", "", cleaned, flags=re.IGNORECASE).strip() or cleaned
        if core.lower().startswith("i "):
            recast = f"{core}, please!"
        else:
            item = core[0].lower() + core[1:] if len(core) > 1 and core[0].isupper() else core
            recast = f"I want {item}, please!"
        return RoleplayTurnResponse(
            reply_en=f"Yay! {recast} Here you go, yummy and sweet!",
            recast_sentence_en=recast,
            praise_zh="表达得真棒！小熊已经开心把美味递给你啦～",
            next_prompt_en="Do you want one more fruit for your family?",
        )
    if scenario.id == "park_friends":
        recast = f"{cleaned}!" if low.startswith("let") else f"Let's {cleaned} together!"
        return RoleplayTurnResponse(
            reply_en=f"Woohoo! {recast} One, two, three, go!",
            recast_sentence_en=recast,
            praise_zh="太活泼啦！小兔子正跟着你的口令一起玩呢！",
            next_prompt_en="What else can we play in the sunny park?",
        )
    if scenario.id == "animal_parade":
        recast = f"{cleaned}!" if low.startswith("i see") else f"I see {cleaned}!"
        return RoleplayTurnResponse(
            reply_en=f"Quack, quack! Yes, {recast} Say hello!",
            recast_sentence_en=recast,
            praise_zh="小眼睛真亮！你用完整英文介绍了池塘小伙伴！",
            next_prompt_en="Look over there! Who else is by the pond?",
        )
    recast = f"{cleaned}!" if low.startswith("i like") else f"I like {cleaned}!"
    return RoleplayTurnResponse(
        reply_en=f"Ta-da! {recast} What a bright magic color!",
        recast_sentence_en=recast,
        praise_zh="魔法礼盒亮起来啦！你挑的颜色超级漂亮！",
        next_prompt_en="Would you like another rainbow color too?",
    )


def evaluate_roleplay_turn(
    *,
    gateway: LLMGateway,
    scenario_id: str,
    child_utterance: str,
    child_name: str,
) -> RoleplayTurnResponse:
    """Celebrate child's English attempt and gently recast into a natural simple full sentence."""
    scenario = SCENARIOS_BY_ID.get(scenario_id)
    if scenario is None:
        raise KeyError(f"Unknown scenario_id: {scenario_id}")

    fallback = _build_offline_recast(scenario, child_utterance)
    sys_prompt = (
        f"You are {scenario.host_name_zh} in a warm children's English picture-book theater "
        f"('{scenario.title_en}') speaking to a zero-foundation 6-year-old named {child_name}.\n"
        "STRICT SLA Recasting Rules:\n"
        "1. NEVER correct, criticize, or mention mistakes.\n"
        "2. Warmly celebrate what the child said in `reply_en` (1-2 ultra-simple joyful English sentences, <=18 words).\n"
        "3. Provide `recast_sentence_en`: one short model sentence (4-8 easy words) gently expanding the child's idea.\n"
        "4. Provide `praise_zh`: one warm encouraging Chinese note (<=22 chars) for parent/child confidence.\n"
        "5. Provide `next_prompt_en`: one super easy follow-up question in English (<=10 words)."
    )
    usr_prompt = f"Child said or tapped: {child_utterance[:120]}"
    llm_res = gateway.complete_structured(
        tier="fast",
        system_prompt=sys_prompt,
        user_prompt=usr_prompt,
        response_model=_RecastSchema,
    )
    if llm_res is None:
        return fallback
    return RoleplayTurnResponse(
        reply_en=sanitize_tutor_hint(llm_res.reply_en, set(), 3, fallback.reply_en),
        recast_sentence_en=sanitize_tutor_hint(
            llm_res.recast_sentence_en, set(), 3, fallback.recast_sentence_en
        ),
        praise_zh=sanitize_tutor_hint(llm_res.praise_zh, set(), 3, fallback.praise_zh),
        next_prompt_en=sanitize_tutor_hint(
            llm_res.next_prompt_en, set(), 3, fallback.next_prompt_en
        ),
    )

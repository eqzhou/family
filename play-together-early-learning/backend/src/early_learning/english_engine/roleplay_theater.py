"""AI Forest Mini-Theater director: 3-act interactive English stage play with warm Recasting."""

from __future__ import annotations

import re
from typing import Literal

from early_learning.english_engine.roleplay_catalog import (
    ROLEPLAY_SCENARIOS,
    SCENARIOS_BY_ID,
    RoleplayQuickReply,
    RoleplayScenario,
    TheaterAct,
)
from pydantic import BaseModel
from qinzi_hub.gateway.llm_gateway import LLMGateway
from qinzi_hub.safety.guardrails import sanitize_tutor_hint

__all__ = [
    "ROLEPLAY_SCENARIOS",
    "SCENARIOS_BY_ID",
    "HostEmotion",
    "RoleplayQuickReply",
    "RoleplayScenario",
    "RoleplayTurnResponse",
    "TheaterAct",
    "evaluate_roleplay_turn",
]

HostEmotion = Literal["happy", "excited", "surprised", "proud", "cozy"]

_KEYWORD_PROP_ICONS: tuple[tuple[str, str], ...] = (
    ("strawberry", "strawberry"),
    ("strawberries", "strawberry"),
    ("watermelon", "watermelon"),
    ("umbrella", "umbrella"),
    ("octopus", "octopus"),
    ("banana", "banana"),
    ("rabbit", "rabbit"),
    ("crown", "trophy_crown"),
    ("story", "studio_storybook"),
    ("apple", "apple"),
    ("igloo", "igloo"),
    ("queen", "queen"),
    ("zebra", "zebra"),
    ("green", "color_green"),
    ("purple", "color_purple"),
    ("yellow", "color_yellow"),
    ("blue", "color_blue"),
    ("pink", "color_pink"),
    ("milk", "milk"),
    ("kite", "kite"),
    ("frog", "frog"),
    ("fish", "fish"),
    ("lion", "lion"),
    ("bird", "bird"),
    ("bear", "bear"),
    ("duck", "duck"),
    ("star", "star"),
    ("jump", "jump"),
    ("clap", "clap"),
    ("spin", "spin"),
    ("stop", "stop"),
    ("egg", "egg"),
    ("cup", "cup"),
    ("box", "box"),
    ("hat", "hat"),
    ("car", "car"),
    ("bus", "bus"),
    ("van", "van"),
    ("cat", "cat"),
    ("dog", "dog"),
    ("fox", "fox"),
    ("sun", "sun"),
    ("red", "color_red"),
    ("run", "run"),
)


class RoleplayTurnResponse(BaseModel):
    """Warm, encouraging AI Recasting & theater stage direction for one interactive turn."""

    reply_en: str
    recast_sentence_en: str
    praise_zh: str
    next_prompt_en: str
    host_emotion: HostEmotion = "happy"
    stage_prop_icon: str = ""
    stage_action_zh: str = ""
    co_star_line_en: str = ""
    next_act_number: int = 2
    act_completed: bool = True
    show_completed: bool = False


class _RecastSchema(BaseModel):
    reply_en: str
    recast_sentence_en: str
    praise_zh: str
    next_prompt_en: str
    host_emotion: HostEmotion = "happy"
    stage_action_zh: str = ""
    co_star_line_en: str = ""


_CJK_OR_FULLWIDTH_RE = re.compile(r"[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]+")


def _safe_english_address(child_name: str) -> str:
    """Return an ASCII English nickname for prompts so Chinese names never leak into English lines."""
    ascii_only = re.sub(r"[^A-Za-z ]+", "", child_name).strip()
    return ascii_only if len(ascii_only) >= 2 else "little friend"


def _ensure_pure_english(text: str, fallback: str) -> str:
    """Strip any stray Chinese characters from English theater dialogue and normalize punctuation."""
    cleaned = sanitize_tutor_hint(text, set(), 3, fallback)
    if _CJK_OR_FULLWIDTH_RE.search(cleaned):
        stripped = _CJK_OR_FULLWIDTH_RE.sub("", cleaned)
        stripped = re.sub(r"\s*,\s*([.!?])", r"\1", stripped)
        stripped = re.sub(r"\s+([,.!?])", r"\1", stripped)
        stripped = re.sub(r",\s*,+", ",", stripped)
        stripped = re.sub(r"\s{2,}", " ", stripped).strip(" ,")
        if len(re.findall(r"[A-Za-z]+", stripped)) < 2:
            return fallback
        if stripped and stripped[-1] not in ".!?":
            stripped += "!"
        return stripped
    return cleaned


def _infer_prop_icon(scenario: RoleplayScenario, act: TheaterAct, utterance: str) -> str:
    low = utterance.lower()
    for qr in act.quick_replies:
        if qr.label_en.lower() == low.strip() or qr.id.replace("_", " ") in low:
            return qr.prop_icon or qr.icon_key
    for other_act in scenario.acts:
        for qr in other_act.quick_replies:
            if qr.label_en.lower() == low.strip():
                return qr.prop_icon or qr.icon_key
    for word, icon in _KEYWORD_PROP_ICONS:
        if re.search(rf"\b{re.escape(word)}\b", low):
            return icon
    return act.quick_replies[0].prop_icon or act.quick_replies[0].icon_key


def _recast_sentence_offline(scenario_id: str, act_number: int, cleaned: str) -> str:
    low = cleaned.lower()
    if scenario_id == "fruit_shop" and act_number == 1:
        core = re.sub(r",?\s*please$", "", cleaned, flags=re.IGNORECASE).strip() or cleaned
        if core.lower().startswith("i "):
            return f"{core}, please!"
        item = core[0].lower() + core[1:] if len(core) > 1 and core[0].isupper() else core
        return f"I want {item}, please!"
    if scenario_id == "park_friends" and act_number == 1:
        return f"{cleaned}!" if low.startswith("let") else f"Let's {cleaned} together!"
    if scenario_id == "animal_parade" and act_number == 1:
        return f"{cleaned}!" if low.startswith("i see") else f"I see {cleaned}!"
    if scenario_id == "rainbow_gifts" and act_number == 1:
        return f"{cleaned}!" if low.startswith("i like") else f"I like {cleaned}!"
    if len(cleaned.split()) >= 3:
        return f"{cleaned}!"
    if scenario_id == "bedtime_castle":
        return f"Good night, {cleaned}!"
    return f"Let's enjoy {cleaned}!"


def _build_offline_recast(
    scenario: RoleplayScenario,
    child_utterance: str,
    act_number: int = 1,
) -> RoleplayTurnResponse:
    cleaned = child_utterance.strip().rstrip(".!?") or "a happy friend"
    clamped_idx = max(0, min(len(scenario.acts) - 1, act_number - 1))
    current_act = scenario.acts[clamped_idx]
    prop_icon = _infer_prop_icon(scenario, current_act, cleaned)
    recast = _recast_sentence_offline(scenario.id, act_number, cleaned)

    is_encore = act_number >= 4
    show_completed = not is_encore and act_number >= len(scenario.acts)
    next_act_number = 4 if is_encore else (len(scenario.acts) if show_completed else act_number + 1)
    next_act = None if (show_completed or is_encore) else scenario.acts[next_act_number - 1]

    if scenario.id == "bedtime_castle":
        emotion: HostEmotion = "cozy"
    elif show_completed:
        emotion = "proud"
    elif act_number == 2:
        emotion = "excited"
    else:
        emotion = "happy"

    if show_completed:
        reply_en = f"Bravo! {recast} What a wonderful show together!"
        next_prompt = scenario.finale_line_en
        praise_zh = f"三幕好戏圆满完成！{scenario.host_name_zh}为你起立鼓掌啦～"
        stage_action = f"{scenario.host_name_zh}和伙伴向你鞠躬致谢，舞台洒满金色星光！"
    elif is_encore:
        reply_en = f"Yay! {recast} Our forest theater loves your voice!"
        next_prompt = "What fun surprise shall we play next on our stage?"
        praise_zh = "加演太精彩啦！你用英文聊得越来越自然咯～"
        stage_action = f"{scenario.host_name_zh}开心地鼓掌，把新道具摆上了舞台！"
    else:
        reply_en = f"Yay! {recast} That fits our story so well!"
        next_prompt = next_act.prompt_en if next_act else scenario.finale_line_en
        praise_zh = f"第 {act_number} 幕演得真棒！我们马上进入第 {next_act_number} 幕～"
        stage_action = f"{scenario.host_name_zh}点点头，把这件道具稳稳摆上了舞台！"

    co_star_line = current_act.co_star_cue_en if (act_number >= 2 or show_completed) else ""
    return RoleplayTurnResponse(
        reply_en=reply_en,
        recast_sentence_en=recast,
        praise_zh=praise_zh,
        next_prompt_en=next_prompt,
        host_emotion=emotion,
        stage_prop_icon=prop_icon,
        stage_action_zh=stage_action,
        co_star_line_en=co_star_line,
        next_act_number=next_act_number,
        act_completed=True,
        show_completed=show_completed,
    )


def evaluate_roleplay_turn(
    *,
    gateway: LLMGateway,
    scenario_id: str,
    child_utterance: str,
    child_name: str,
    act_number: int = 1,
    history: list[tuple[str, str]] | None = None,
) -> RoleplayTurnResponse:
    """Celebrate child's English attempt, advance the 3-act stage plot, and gently recast."""
    scenario = SCENARIOS_BY_ID.get(scenario_id)
    if scenario is None:
        raise KeyError(f"Unknown scenario_id: {scenario_id}")

    fallback = _build_offline_recast(scenario, child_utterance, act_number=act_number)
    clamped_idx = max(0, min(len(scenario.acts) - 1, act_number - 1))
    current_act = scenario.acts[clamped_idx]
    is_encore = act_number >= 4
    show_completed = fallback.show_completed
    next_act = (
        None
        if (show_completed or is_encore)
        else scenario.acts[min(len(scenario.acts) - 1, act_number)]
    )

    stage_goal = (
        f"This is the FINAL Act 3 curtain call! Celebrate completing '{scenario.title_en}' warmly "
        f"and make `next_prompt_en` a joyful closing line like '{scenario.finale_line_en}'."
        if show_completed
        else (
            "This is free Encore improvisation after the main show. Keep the playful conversation going!"
            if is_encore
            else (
                f"Now smoothly bridge into Act {next_act.act_number} ('{next_act.act_title_zh}'): "
                f"your `next_prompt_en` should naturally ask '{next_act.prompt_en}' (<=12 words)."
                if next_act is not None
                else ""
            )
        )
    )

    english_nickname = _safe_english_address(child_name)
    sys_prompt = (
        f"You are {scenario.host_name_en} performing in a magical 3-act "
        f"children's English puppet theater ('{scenario.title_en}') for a 4-7yo beginner "
        f"(call them '{english_nickname}', 'my friend', or 'little star'—NEVER use Chinese!).\n"
        f"Current act: Act {act_number} ({current_act.act_title_zh}). {stage_goal}\n"
        "STRICT SLA Recasting & Pure-English Theater Rules:\n"
        "1. NEVER correct, criticize, or mention mistakes.\n"
        "2. ALL English fields (`reply_en`, `recast_sentence_en`, `next_prompt_en`, `co_star_line_en`) "
        "MUST be 100% PURE ENGLISH ONLY with ZERO Chinese characters (NEVER write 姐姐 or 弟弟!).\n"
        "3. `reply_en`: warm, lively in-character English reaction (1-2 simple sentences, <=18 words).\n"
        "4. `recast_sentence_en`: one natural easy English model sentence (4-9 words) gently expanding the child's idea.\n"
        "5. `praise_zh`: warm encouraging Chinese note (<=24 chars).\n"
        "6. `next_prompt_en`: next super-easy English cue for the stage (<=14 words).\n"
        "7. `host_emotion`: one of happy/excited/surprised/proud/cozy.\n"
        "8. `stage_action_zh`: one vivid Chinese stage-action caption (10-24 chars) describing what happens on stage.\n"
        "9. `co_star_line_en`: short cheerful pure-English cheer (<=7 words) from the co-star for Acts 2-3, or empty string for Act 1."
    )
    history_lines = [
        f"- {role}: {text[:100]}" for role, text in (history or [])[-6:] if text.strip()
    ]
    history_block = "\nRecent stage dialogue:\n" + "\n".join(history_lines) if history_lines else ""
    usr_prompt = f"Child said or tapped in Act {act_number}: {child_utterance[:120]}{history_block}"

    llm_res = gateway.complete_structured(
        tier="fast",
        system_prompt=sys_prompt,
        user_prompt=usr_prompt,
        response_model=_RecastSchema,
    )
    if llm_res is None:
        return fallback

    co_star_line = (
        _ensure_pure_english(llm_res.co_star_line_en, fallback.co_star_line_en)
        if (act_number >= 2 or show_completed)
        else ""
    )
    return RoleplayTurnResponse(
        reply_en=_ensure_pure_english(llm_res.reply_en, fallback.reply_en),
        recast_sentence_en=_ensure_pure_english(
            llm_res.recast_sentence_en, fallback.recast_sentence_en
        ),
        praise_zh=sanitize_tutor_hint(llm_res.praise_zh, set(), 3, fallback.praise_zh),
        next_prompt_en=_ensure_pure_english(llm_res.next_prompt_en, fallback.next_prompt_en),
        host_emotion=llm_res.host_emotion,
        stage_prop_icon=fallback.stage_prop_icon,
        stage_action_zh=sanitize_tutor_hint(
            llm_res.stage_action_zh, set(), 3, fallback.stage_action_zh
        ),
        co_star_line_en=co_star_line,
        next_act_number=fallback.next_act_number,
        act_completed=fallback.act_completed,
        show_completed=fallback.show_completed,
    )

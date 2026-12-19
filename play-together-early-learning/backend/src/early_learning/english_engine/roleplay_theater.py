"""AI Forest Mini-Theater director: 3-act branching English play with warm Recasting."""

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
from early_learning.english_engine.roleplay_helpers import (
    ensure_pure_english,
    extract_choice_anchor,
    extract_matched_vocab_ids,
    infer_prop_icon,
    safe_english_address,
    stage_sentence_bounds,
)
from early_learning.english_engine.theater_custom_catalog import build_role_swap_act_prompts
from pydantic import BaseModel, Field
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
    matched_vocab_ids: list[str] = Field(default_factory=list)
    next_quick_replies: list[RoleplayQuickReply] = Field(default_factory=list)


class _RecastSchema(BaseModel):
    reply_en: str
    recast_sentence_en: str
    praise_zh: str
    next_prompt_en: str
    host_emotion: HostEmotion = "happy"
    stage_action_zh: str = ""
    co_star_line_en: str = ""


def _recast_sentence_offline(
    scenario_id: str, act_number: int, cleaned: str, *, role_swap: bool, english_stage: str
) -> str:
    low = cleaned.lower()
    if role_swap:
        return f"{cleaned}!" if len(cleaned.split()) >= 3 else f"Here is {cleaned}!"
    if english_stage.upper() == "E0":
        short_core = re.sub(r",?\s*please$", "", cleaned, flags=re.IGNORECASE).strip()
        words = short_core.split()
        return f"{' '.join(words[:4])}!" if words else "Yay, happy!"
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
    if scenario_id.startswith("bedtime_"):
        return f"Good night, {cleaned}!"
    return f"Let's enjoy {cleaned}!"


def _build_offline_recast(
    scenario: RoleplayScenario,
    child_utterance: str,
    *,
    act_number: int = 1,
    english_stage: str = "E1",
    prior_choices: list[str] | None = None,
    role_swap: bool = False,
) -> RoleplayTurnResponse:
    cleaned = child_utterance.strip().rstrip(".!?") or "a happy friend"
    clamped_idx = max(0, min(len(scenario.acts) - 1, act_number - 1))
    current_act = scenario.acts[clamped_idx]
    prop_icon = infer_prop_icon(scenario, current_act, cleaned)
    recast = _recast_sentence_offline(
        scenario.id, act_number, cleaned, role_swap=role_swap, english_stage=english_stage
    )
    matched_vocab = extract_matched_vocab_ids(cleaned)
    anchor = extract_choice_anchor([*(prior_choices or ()), cleaned])

    is_encore = act_number >= 4
    show_completed = not is_encore and act_number >= len(scenario.acts)
    next_act_number = 4 if is_encore else (len(scenario.acts) if show_completed else act_number + 1)
    next_act = None if (show_completed or is_encore) else scenario.acts[next_act_number - 1]
    next_quick_replies: list[RoleplayQuickReply] = []

    if scenario.category_tag == "睡前晚安":
        emotion: HostEmotion = "cozy"
    elif show_completed:
        emotion = "proud"
    elif act_number == 2:
        emotion = "excited"
    else:
        emotion = "happy"

    if role_swap and not show_completed and not is_encore:
        next_prompt, next_quick_replies = build_role_swap_act_prompts(scenario, next_act_number)
        reply_en = f"Ooh, thank you, boss! {recast} You run the best show!"
        praise_zh = f"小店长第 {act_number} 幕主持得超棒！马上进入第 {next_act_number} 幕～"
        stage_action = f"{scenario.host_name_zh}开心地当起了小客人，期待地望着你！"
    elif show_completed:
        callback = f" I loved our {anchor}!" if anchor and english_stage != "E0" else ""
        reply_en = f"Bravo! {recast}{callback} What a wonderful show together!"
        next_prompt = scenario.finale_line_en
        praise_zh = f"三幕好戏圆满完成！{scenario.host_name_zh}为你起立鼓掌啦～"
        stage_action = f"{scenario.host_name_zh}和伙伴向你鞠躬致谢，舞台洒满金色星光！"
    elif is_encore:
        reply_en = f"Yay! {recast} Our forest theater loves your voice!"
        next_prompt = "What fun surprise shall we play next on our stage?"
        praise_zh = "加演太精彩啦！你用英文聊得越来越自然咯～"
        stage_action = f"{scenario.host_name_zh}开心地鼓掌，把新道具摆上了舞台！"
    else:
        base_next = next_act.prompt_en if next_act else scenario.finale_line_en
        if anchor and act_number == 1 and english_stage != "E0":
            next_prompt = f"With {anchor} ready! {base_next}"
        else:
            next_prompt = base_next
        reply_en = f"Yay! {recast} That fits our story so well!"
        praise_zh = f"第 {act_number} 幕演得真棒！我们马上进入第 {next_act_number} 幕～"
        stage_action = f"{scenario.host_name_zh}点点头，把这件道具稳稳摆上了舞台！"

    co_star_line = (
        f"Yay, {anchor}!"
        if (act_number >= 2 and anchor and not current_act.co_star_cue_en)
        else (current_act.co_star_cue_en if (act_number >= 2 or show_completed) else "")
    )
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
        matched_vocab_ids=matched_vocab,
        next_quick_replies=next_quick_replies,
    )


def evaluate_roleplay_turn(
    *,
    gateway: LLMGateway,
    scenario_id: str,
    child_utterance: str,
    child_name: str,
    act_number: int = 1,
    history: list[tuple[str, str]] | None = None,
    child_age_years: float = 5.0,
    english_stage: str = "E1",
    prior_choices: list[str] | None = None,
    role_swap: bool = False,
    custom_scenario: RoleplayScenario | None = None,
) -> RoleplayTurnResponse:
    """Celebrate child's English attempt, branch the 3-act plot, and gently recast."""
    scenario = (
        custom_scenario
        if (custom_scenario is not None and custom_scenario.id == scenario_id)
        else SCENARIOS_BY_ID.get(scenario_id)
    )
    if scenario is None:
        raise KeyError(f"Unknown scenario_id: {scenario_id}")

    fallback = _build_offline_recast(
        scenario,
        child_utterance,
        act_number=act_number,
        english_stage=english_stage,
        prior_choices=prior_choices,
        role_swap=role_swap,
    )
    clamped_idx = max(0, min(len(scenario.acts) - 1, act_number - 1))
    current_act = scenario.acts[clamped_idx]
    is_encore = act_number >= 4
    show_completed = fallback.show_completed
    next_act = (
        None
        if (show_completed or is_encore)
        else scenario.acts[min(len(scenario.acts) - 1, act_number)]
    )
    min_w, max_w, stage_guide = stage_sentence_bounds(english_stage, child_age_years)
    prior_block = (
        f"Earlier act choices to weave in warmly: {', '.join(c[:40] for c in (prior_choices or ())[-3:])}.\n"
        if prior_choices
        else ""
    )
    role_block = (
        "ROLE-SWAP MODE: The child is playing the SHOPKEEPER/BOSS/HOST and you are the cheerful guest!\n"
        if role_swap
        else ""
    )
    stage_goal = (
        f"This is the FINAL Act 3 curtain call! Celebrate completing '{scenario.title_en}' warmly "
        f"and make `next_prompt_en` a joyful closing line like '{scenario.finale_line_en}'."
        if show_completed
        else (
            "This is free Encore improvisation after the main show. Keep the playful conversation going!"
            if is_encore
            else (
                f"Bridge into Act {next_act.act_number} ('{next_act.act_title_zh}'): "
                f"reference prior choices if any, and ask something like '{fallback.next_prompt_en}'."
                if next_act is not None
                else ""
            )
        )
    )
    english_nickname = safe_english_address(child_name)
    sys_prompt = (
        f"You are {scenario.host_name_en} performing in a magical 3-act "
        f"children's English puppet theater ('{scenario.title_en}') for a {child_age_years:.1f}yo "
        f"(stage {english_stage}, call them '{english_nickname}', 'my friend', or 'little star'—NEVER use Chinese!).\n"
        f"{role_block}{prior_block}Current act: Act {act_number} ({current_act.act_title_zh}). {stage_goal}\n"
        "STRICT SLA Recasting & Pure-English Theater Rules:\n"
        "1. NEVER correct, criticize, or mention mistakes.\n"
        "2. ALL English fields (`reply_en`, `recast_sentence_en`, `next_prompt_en`, `co_star_line_en`) "
        "MUST be 100% PURE ENGLISH ONLY with ZERO Chinese characters.\n"
        f"3. `recast_sentence_en`: {min_w}-{max_w} words ({stage_guide}), gently expanding the child's idea.\n"
        f"4. `reply_en`: warm in-character reaction ({stage_guide}, <=18 words).\n"
        "5. `praise_zh`: warm encouraging Chinese note (<=24 chars).\n"
        "6. `next_prompt_en`: next easy English cue (<=14 words).\n"
        "7. `host_emotion`: one of happy/excited/surprised/proud/cozy.\n"
        "8. `stage_action_zh`: vivid Chinese stage-action caption (10-24 chars).\n"
        "9. `co_star_line_en`: short pure-English cheer (<=7 words) for Acts 2-3, or empty string for Act 1."
    )
    history_lines = [f"- {role}: {text[:100]}" for role, text in (history or [])[-6:] if text.strip()]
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
        ensure_pure_english(llm_res.co_star_line_en, fallback.co_star_line_en)
        if (act_number >= 2 or show_completed)
        else ""
    )
    return RoleplayTurnResponse(
        reply_en=ensure_pure_english(llm_res.reply_en, fallback.reply_en),
        recast_sentence_en=ensure_pure_english(
            llm_res.recast_sentence_en, fallback.recast_sentence_en
        ),
        praise_zh=sanitize_tutor_hint(llm_res.praise_zh, set(), 3, fallback.praise_zh),
        next_prompt_en=ensure_pure_english(llm_res.next_prompt_en, fallback.next_prompt_en),
        host_emotion=llm_res.host_emotion,
        stage_prop_icon=fallback.stage_prop_icon,
        stage_action_zh=sanitize_tutor_hint(
            llm_res.stage_action_zh, set(), 3, fallback.stage_action_zh
        ),
        co_star_line_en=co_star_line,
        next_act_number=fallback.next_act_number,
        act_completed=fallback.act_completed,
        show_completed=fallback.show_completed,
        matched_vocab_ids=fallback.matched_vocab_ids,
        next_quick_replies=fallback.next_quick_replies,
    )

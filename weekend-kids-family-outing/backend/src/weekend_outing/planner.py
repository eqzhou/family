"""Dual-weather (sunny + rainy) outing planner using LLMGateway with offline fallback."""

from __future__ import annotations

import logging
import uuid

from pydantic import BaseModel, Field
from qinzi_hub.domain.models import ChildProfile
from qinzi_hub.gateway.llm_gateway import LLMGateway
from qinzi_hub.safety.quota import QuotaExceededError

from weekend_outing.domain import (
    CATEGORY_LABELS_ZH,
    BingoTaskItem,
    GeneratedBy,
    OutingCategory,
    OutingPackingTemplate,
    OutingPlace,
    OutingTimelineSlot,
    PackingItem,
    WeatherPlanOption,
)

logger = logging.getLogger(__name__)
_ALLOWED_KINDS = frozenset({"travel", "activity", "meal", "nap", "buffer"})


class _LlmTimelineSlot(BaseModel):
    time_slot: str = Field(min_length=1, max_length=32)
    title_zh: str = Field(min_length=1, max_length=60)
    detail_zh: str = Field(default="", max_length=160)
    kind: str = Field(default="activity", max_length=16)


class _LlmWeatherPlan(BaseModel):
    title_zh: str = Field(min_length=2, max_length=80)
    summary_zh: str = Field(default="", max_length=240)
    timeline: list[_LlmTimelineSlot] = Field(min_length=3, max_length=12)


class _LlmBingoItem(BaseModel):
    task_zh: str = Field(min_length=2, max_length=80)
    hint_zh: str = Field(default="", max_length=100)
    skill_tag: str = Field(default="自然观察", max_length=24)


class _LlmDualOutingSchema(BaseModel):
    title_zh: str = Field(min_length=2, max_length=80)
    sunny_plan: _LlmWeatherPlan
    rainy_plan: _LlmWeatherPlan
    bingo_items: list[_LlmBingoItem] = Field(min_length=4, max_length=10)


def _ensure_buffers(timeline: list[OutingTimelineSlot], is_rainy: bool) -> list[OutingTimelineSlot]:
    """Guarantee both meal and nap/rest buffer slots exist for kid-friendly pacing."""
    out = list(timeline)
    if not any(s.kind == "meal" or "午饭" in s.title_zh or "餐" in s.title_zh for s in out):
        out.append(OutingTimelineSlot(
            time_slot="12:00-13:00", title_zh="亲子简餐与补水",
            detail_zh="避开正午人流，准备易消化餐食与温水，顺便复盘上午发现。", kind="meal",
        ))
    if not any(s.kind == "nap" or "午睡" in s.title_zh or "休息" in s.title_zh for s in out):
        nap_detail = (
            "小龄宝贝在推车或返程车上小睡；室内馆可在母婴/休息角安静翻绘本。"
            if is_rainy
            else "安排阴凉野餐垫或车内小睡缓冲，避免下午过度疲惫闹觉。"
        )
        out.append(OutingTimelineSlot(
            time_slot="13:15-14:45", title_zh="午睡 / 安静充电缓冲", detail_zh=nap_detail, kind="nap",
        ))
    return out[:12]


def _normalize_weather_plan(raw: _LlmWeatherPlan, is_rainy: bool) -> WeatherPlanOption:
    slots: list[OutingTimelineSlot] = []
    for item in raw.timeline:
        kind_raw = item.kind.strip().lower()
        kind = kind_raw if kind_raw in _ALLOWED_KINDS else "activity"
        slots.append(OutingTimelineSlot(
            time_slot=item.time_slot.strip()[:32], title_zh=item.title_zh.strip()[:60],
            detail_zh=item.detail_zh.strip()[:160], kind=kind,  # type: ignore[arg-type]
        ))
    return WeatherPlanOption(
        title_zh=raw.title_zh.strip()[:80], summary_zh=raw.summary_zh.strip()[:240],
        timeline=_ensure_buffers(slots, is_rainy=is_rainy),
    )


def _child_focus_hints(children: list[ChildProfile]) -> tuple[str, str, str]:
    if not children:
        return "自然观察", "red / blue", "恐龙与小动物"
    interests: list[str] = []
    for ch in children:
        for tag in ch.interests[:3]:
            if tag and tag not in interests:
                interests.append(tag)
    interest_hint = "、".join(interests[:3]) if interests else "自然与小动物"
    max_math = max((ch.math_stage for ch in children), default="M0")
    math_hint = {
        "M0": "点数 1–5 件自然宝物", "M1": "凑 10 挑战与比多比少",
        "M2": "数步数跳数轴或估算距离", "M3": "观察票价/分组公平分配小推理",
    }.get(max_math, "点数 1–5 件宝物")
    max_en = max((ch.english_stage for ch in children), default="E0")
    en_hint = {
        "E0": "指认 red / green / bird 等单词", "E1": "说出 colors + nouns 短语",
        "E2": "用 I see a... 造一句简单英语", "E3": "描述天气和所见并问一个简单英文问题",
    }.get(max_en, "听指颜色单词")
    return math_hint, en_hint, interest_hint


def _build_default_bingo(children: list[ChildProfile], category: OutingCategory) -> list[BingoTaskItem]:
    math_hint, en_hint, interest_hint = _child_focus_hints(children)
    scene_item = {
        "water_play": ("观察水面波纹", "扔一片小树叶看看波纹怎么扩散", "科学感官"),
        "museum": ("找一件最喜欢的展品", "回来用一句话告诉爸妈为什么喜欢", "表达记忆"),
        "camping": ("听 3 种自然声音", "闭上眼睛 15 秒，听风声、鸟声或虫鸣", "专注力"),
        "park": ("找 3 种不同形状的叶子", "摸一摸边缘是光滑还是锯齿状", "自然观察"),
        "custom": ("找一个平时没见过的细节", "和家人悄悄比赛谁先发现", "观察力"),
    }[category]
    raw_items = [
        ("数数小达人", math_hint, "数感融合"),
        ("英语小耳朵", en_hint, "英语启蒙"),
        scene_item,
        ("寻找彩虹色", "在周围找到红、黄、绿三种颜色的自然或建筑", "色彩感知"),
        (f"寻找与「{interest_hint}」有关的线索", "发现形状相似的云朵、雕塑或绘本元素", "兴趣连结"),
        ("小帮手任务", "自己背小水壶或帮忙把垃圾放进回收袋", "生活自理"),
        ("悄悄话夸夸站", "和同行小伙伴击掌，夸对方今天一个棒棒的地方", "社交情感"),
        ("零屏五官小侦探", "说出今天闻到、听到或摸到最舒服的一件事", "感官体验"),
    ]
    return [
        BingoTaskItem(id=f"bingo_{i + 1}", task_zh=t, hint_zh=h, skill_tag=tag, done=False)
        for i, (t, h, tag) in enumerate(raw_items)
    ]


def _normalize_bingo(
    raw_items: list[_LlmBingoItem], children: list[ChildProfile], category: OutingCategory
) -> list[BingoTaskItem]:
    items = [
        BingoTaskItem(
            id=f"bingo_{i + 1}", task_zh=it.task_zh.strip()[:80],
            hint_zh=it.hint_zh.strip()[:100], skill_tag=it.skill_tag.strip()[:24] or "自然观察",
        )
        for i, it in enumerate(raw_items[:8])
    ]
    if len(items) < 6:
        existing_titles = {it.task_zh for it in items}
        for fb in _build_default_bingo(children, category):
            if len(items) >= 6:
                break
            if fb.task_zh not in existing_titles:
                items.append(fb.model_copy(update={"id": f"bingo_{len(items) + 1}"}))
    return items[:8]


def build_offline_dual_plan(
    *,
    children: list[ChildProfile],
    category: OutingCategory,
    place: OutingPlace | None,
    title_hint: str,
    drive_limit_minutes: int,
    needs_stroller: bool,
) -> tuple[str, WeatherPlanOption, WeatherPlanOption, list[BingoTaskItem]]:
    """Deterministic kid-friendly sunny/rainy dual itinerary with nap/meal buffers."""
    cat_label = CATEGORY_LABELS_ZH.get(category, "亲子出游")
    place_label = place.name_zh if place else f"{cat_label}好去处"
    plan_title = title_hint.strip() or f"周末{cat_label} · {place_label}"
    stroller_note = "优先无障碍坡道与电梯，方便推车通行。" if needs_stroller else "轻装出行，留出奔跑探索空间。"
    drive_min = place.drive_minutes if place else min(drive_limit_minutes, 30)
    sunny = WeatherPlanOption(
        title_zh=f"晴天方案：{place_label}悠闲探索",
        summary_zh=f"车程约 {drive_min} 分钟，上午放电研学，中午避晒简餐与午睡充电。{stroller_note}",
        timeline=[
            OutingTimelineSlot(time_slot="09:00-09:30", title_zh="轻装出发与车上热身", detail_zh=f"车程约 {drive_min} 分钟，不看屏幕，玩猜颜色或动物接龙。", kind="travel"),
            OutingTimelineSlot(time_slot="09:30-11:45", title_zh="主线探索 & 零屏寻宝 BINGO", detail_zh="边走边完成寻宝卡上的观察、数数与英语词任务，每 30 分钟喝一口温水。", kind="activity"),
            OutingTimelineSlot(time_slot="11:45-12:45", title_zh="阴凉处午餐补给", detail_zh="提前备好洗手湿巾、水果盒与易消化简餐，避开排队高峰。", kind="meal"),
            OutingTimelineSlot(time_slot="12:45-14:30", title_zh="午睡与安静充电缓冲", detail_zh="小龄宝贝午睡或树荫歇脚，爸妈轮流放松聊天。", kind="nap"),
            OutingTimelineSlot(time_slot="14:30-16:00", title_zh="轻松收尾与自由合影", detail_zh="挑一个最喜欢的角落拍张合影，趁孩子还有精力愉快返程。", kind="activity"),
        ],
    )
    rainy_place = place.name_zh if (place and place.rain_friendly) else "室内绘本馆 / 科技博物馆"
    rainy = WeatherPlanOption(
        title_zh=f"雨天备选：{rainy_place}慢时光",
        summary_zh=f"雨天无缝切换至室内防滑避雨空间，保留用餐与午休缓冲。{stroller_note}",
        timeline=[
            OutingTimelineSlot(time_slot="09:30-10:00", title_zh="避雨抵达与换干爽鞋袜", detail_zh="提前核对预约码，备好折叠伞与雨具收纳袋。", kind="travel"),
            OutingTimelineSlot(time_slot="10:00-11:50", title_zh="室内主题打卡与寻宝卡", detail_zh="把户外寻宝迁移到展品/图书里，找颜色、数展件、低声分享发现。", kind="activity"),
            OutingTimelineSlot(time_slot="11:50-12:50", title_zh="温热午餐与洗手休息", detail_zh="室内空调偏凉记得添薄外套，补充温水与暖胃食物。", kind="meal"),
            OutingTimelineSlot(time_slot="12:50-14:30", title_zh="午睡 / 安静绘本缓冲", detail_zh="找休息角安静听家长轻声读一本书，或返程车内安稳午睡。", kind="nap"),
            OutingTimelineSlot(time_slot="14:30-15:45", title_zh="雨后观察与回家复盘", detail_zh="若雨停可短暂踩小水洼观察蜗牛；回家把最开心的一句话记录进成长册。", kind="buffer"),
        ],
    )
    return plan_title, sunny, rainy, _build_default_bingo(children, category)


def build_packing_from_template(template: OutingPackingTemplate | None) -> list[PackingItem]:
    if template is None:
        return []
    return [
        PackingItem(id=f"pk_{uuid.uuid4().hex[:8]}", label_zh=it.label_zh, essential=it.essential)
        for it in template.items
    ]


def generate_dual_outing_plan(
    *,
    gateway: LLMGateway | None,
    children: list[ChildProfile],
    category: OutingCategory,
    place: OutingPlace | None,
    title_hint: str,
    drive_limit_minutes: int,
    needs_stroller: bool,
    notes_zh: str,
) -> tuple[str, WeatherPlanOption, WeatherPlanOption, list[BingoTaskItem], GeneratedBy]:
    """Generate sunny/rainy dual plans + 6-8 BINGO tasks via LLMGateway with offline fallback."""
    if gateway is None:
        t, s, r, b = build_offline_dual_plan(
            children=children, category=category, place=place, title_hint=title_hint,
            drive_limit_minutes=drive_limit_minutes, needs_stroller=needs_stroller,
        )
        return t, s, r, b, "offline_fallback"

    child_briefs = [
        f"{ch.display_name}({ch.age_years}岁, 兴趣:{'/'.join(ch.interests[:3]) or '自然探索'}, 数学:{ch.math_stage}, 英语:{ch.english_stage})"
        for ch in children
    ] or ["学龄前宝贝(4岁, 数学:M0, 英语:E0)"]
    place_desc = (
        f"指定去处：{place.name_zh}（{place.setting_type}, 车程{place.drive_minutes}分钟, 雨天可用:{'是' if place.rain_friendly else '否'}, 避坑:{place.pitfall_notes_zh or '无'}）"
        if place
        else f"未指定具体地点，偏好车程≤{drive_limit_minutes}分钟"
    )
    sys_prompt = (
        "你是经验丰富的亲子出游副驾驶规划师，擅长为零屏幕、低焦虑家庭设计周末行程。"
        "严格输出结构化 JSON，包含：1) title_zh；2) sunny_plan（晴天主方案，timeline 必须含 kind=meal 用餐与 kind=nap 午睡/休息缓冲）；"
        "3) rainy_plan（雨天室内备选，同样必须含 meal 与 nap 缓冲）；"
        "4) bingo_items（6–8 项零屏户外研学寻宝任务，融合孩子的年龄、兴趣、数学与英语阶段，绝不包含手机/平板活动）。"
    )
    user_prompt = (
        f"出游主题：{CATEGORY_LABELS_ZH.get(category, '亲子出游')}；期望标题：{title_hint or '自动拟定'}；"
        f"参与孩子：{'；'.join(child_briefs)}；{place_desc}；"
        f"推车需求：{'需要推车无障碍' if needs_stroller else '无硬性要求'}；家长备注：{notes_zh.strip() or '无'}。"
    )
    try:
        llm_res = gateway.complete_structured(
            tier="fast", system_prompt=sys_prompt, user_prompt=user_prompt,
            response_model=_LlmDualOutingSchema,
        )
    except QuotaExceededError:
        raise
    except Exception:
        logger.warning("LLM outing plan generation failed; falling back to offline dual plan", exc_info=True)
        llm_res = None

    if llm_res is None:
        t, s, r, b = build_offline_dual_plan(
            children=children, category=category, place=place, title_hint=title_hint,
            drive_limit_minutes=drive_limit_minutes, needs_stroller=needs_stroller,
        )
        return t, s, r, b, "offline_fallback"

    return (
        title_hint.strip() or llm_res.title_zh.strip()[:80],
        _normalize_weather_plan(llm_res.sunny_plan, is_rainy=False),
        _normalize_weather_plan(llm_res.rainy_plan, is_rainy=True),
        _normalize_bingo(llm_res.bingo_items, children, category),
        "ai",
    )

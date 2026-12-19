"""Four single-responsibility pedagogical agents with OpenAI Structured Outputs & offline fallbacks."""

from __future__ import annotations

from datetime import date

from early_learning.curriculum.catalog import (
    CORE_VOCAB,
    MATH_SKILL_TITLES_ZH,
    MATH_SKILLS_BY_STAGE,
    STAGE_UNLOCK_ORDER_ENGLISH,
    STAGE_UNLOCK_ORDER_MATH,
    VOCAB_BY_ID,
)
from early_learning.curriculum.pedagogy import (
    age_stage_ceilings,
    build_misconception_scaffold_zh,
    can_auto_advance_stage,
    has_unconsolidated_stage_struggle,
    select_zpd_math_skills,
)
from early_learning.english_engine.generator import (
    StoryPageDTO,
    WordSelection,
    build_default_story_pages,
)
from early_learning.math_engine.models import MathProblem
from pydantic import BaseModel, Field
from qinzi_hub.domain.models import ChildProfile, MasteryRecord, ParentReport
from qinzi_hub.gateway.llm_gateway import LLMGateway
from qinzi_hub.safety.guardrails import sanitize_tutor_hint
from qinzi_hub.time_utils import app_today

_NEXT_MATH_STAGE: dict[str, str] = dict(
    zip(STAGE_UNLOCK_ORDER_MATH, STAGE_UNLOCK_ORDER_MATH[1:], strict=False)
)
_NEXT_ENGLISH_STAGE: dict[str, str] = dict(
    zip(STAGE_UNLOCK_ORDER_ENGLISH, STAGE_UNLOCK_ORDER_ENGLISH[1:], strict=False)
)


class _HintSchema(BaseModel):
    hint_zh: str


class _StoryPageItem(BaseModel):
    english_text: str
    highlight_word: str
    icon_key: str


class _MicroStorySchema(BaseModel):
    pages: list[_StoryPageItem] = Field(min_length=4, max_length=4)


class _ParentReportSchema(BaseModel):
    summary_headline: str
    strengths: list[str] = Field(min_length=1, max_length=3)
    focus_points: list[str] = Field(min_length=1, max_length=3)
    dinner_table_prompts: list[str] = Field(min_length=3, max_length=3)


class PlannerAgent:
    """Curriculum planner that adapts math/english stages and prioritizes review skills."""

    def compute_stage_upgrades(
        self, child: ChildProfile, mastery: list[MasteryRecord]
    ) -> tuple[str, str]:
        math_map = {m.skill_id: m for m in mastery if m.domain == "math"}
        eng_map = {
            m.skill_id: m for m in mastery if m.domain == "english" and m.skill_id in VOCAB_BY_ID
        }
        mastered_words = {sid for sid, m in eng_map.items() if m.level >= 1}
        math_ceiling, eng_ceiling = age_stage_ceilings(child.age_years)

        cur_math = child.math_stage
        stage_skills = MATH_SKILLS_BY_STAGE.get(cur_math, [])
        mastered_in_stage = sum(
            1 for sid in stage_skills if sid in math_map and math_map[sid].level >= 1
        )
        next_math = _NEXT_MATH_STAGE.get(cur_math, cur_math)
        if (
            stage_skills
            and mastered_in_stage >= max(2, len(stage_skills) - 1)
            and not has_unconsolidated_stage_struggle(stage_skills, math_map)
            and can_auto_advance_stage(cur_math, next_math, math_ceiling, STAGE_UNLOCK_ORDER_MATH)
        ):
            cur_math = next_math

        cur_eng = child.english_stage
        thresholds = {"E0": 6, "E1": 14, "E2": 24}
        stage_vocab = [w.id for w in CORE_VOCAB if w.stage == cur_eng]
        next_eng = _NEXT_ENGLISH_STAGE.get(cur_eng, cur_eng)
        if (
            cur_eng in thresholds
            and len(mastered_words) >= thresholds[cur_eng]
            and not has_unconsolidated_stage_struggle(stage_vocab, eng_map)
            and can_auto_advance_stage(cur_eng, next_eng, eng_ceiling, STAGE_UNLOCK_ORDER_ENGLISH)
        ):
            cur_eng = next_eng

        return cur_math, cur_eng

    def select_today_math_skills(
        self,
        math_stage: str,
        mastery: list[MasteryRecord],
        count: int = 2,
        *,
        as_of: date | None = None,
    ) -> list[str]:
        return select_zpd_math_skills(math_stage, mastery, count=count, as_of=as_of)


class MathCoachAgent:
    """Socratic math tutor that NEVER reveals answers on early attempts."""

    def __init__(self, gateway: LLMGateway) -> None:
        self._gateway = gateway

    def generate_socratic_hint(
        self,
        problem: MathProblem,
        wrong_answer: str,
        attempt_number: int,
        child: ChildProfile,
        *,
        misconception_tag: str = "",
    ) -> str:
        fallback = build_misconception_scaffold_zh(problem, misconception_tag, attempt_number)

        if attempt_number >= 3:
            return fallback

        interest = child.interests[0] if child.interests else "小星星"
        diag_note = (
            "（可能漏数/多数了1个，启发ta用手指逐个点图）"
            if misconception_tag == "off_by_one_counting"
            else "（可能十位满十组没看清，启发ta先看满十的一组）"
            if misconception_tag == "tens_place_value_slip"
            else ""
        )
        sys_prompt = (
            f"你是一位温柔的儿童苏格拉底数学启蒙导师，面对{child.age_years}岁的孩子。"
            "孩子答错了，请用1-2句温暖、口语化、不超40个汉字的话启发ta观察画面（十格阵/圆点/分合树/天平）。"
            f"{diag_note}"
            f"绝对禁止在回复中直接说出或写出正确答案（严禁出现：{', '.join(problem.forbidden_spoiler_tokens)}）！"
        )
        usr_prompt = (
            f"孩子昵称：{child.display_name}（喜欢{interest}）。题目：{problem.prompt_zh} "
            f"（算式 {problem.equation_display}）。孩子刚才答了：{wrong_answer}（第 {attempt_number} 次尝试）。"
        )
        llm_res = self._gateway.complete_structured(
            tier="fast",
            system_prompt=sys_prompt,
            user_prompt=usr_prompt,
            response_model=_HintSchema,
        )
        if llm_res is None:
            return fallback

        return sanitize_tutor_hint(
            hint_text=llm_res.hint_zh,
            forbidden_tokens=set(problem.forbidden_spoiler_tokens),
            attempt_number=attempt_number,
            fallback_hint=fallback,
        )


class EnglishBuddyAgent:
    """Bilingual storybook & TPR coach strictly constrained to i+1 vocabulary."""

    def __init__(self, gateway: LLMGateway) -> None:
        self._gateway = gateway

    def build_story_pages(self, words: WordSelection, child: ChildProfile) -> list[StoryPageDTO]:
        fallback = build_default_story_pages(words)
        valid_icons = {w.icon_key for w in CORE_VOCAB}
        word_list = ", ".join(w.word for w in words.target_words)

        sys_prompt = (
            "You write 4-page ultra-simple English micro-storybooks for a zero-foundation 6-year-old. "
            "Each page MUST have 3 to 7 simple English words ONLY, warm & rhythmic, zero Chinese. "
            f"Use ONLY icons from this set: {sorted(valid_icons)}."
        )
        usr_prompt = (
            f"Target words to weave in: {word_list}. "
            "Return exactly 4 pages with english_text, highlight_word, and icon_key."
        )
        llm_res = self._gateway.complete_structured(
            tier="fast",
            system_prompt=sys_prompt,
            user_prompt=usr_prompt,
            response_model=_MicroStorySchema,
        )
        if llm_res is None or len(llm_res.pages) != 4:
            return fallback

        pages: list[StoryPageDTO] = []
        colors = ["#F59E0B", "#EF4444", "#10B981", "#3B82F6"]
        for idx, item in enumerate(llm_res.pages):
            icon = item.icon_key if item.icon_key in valid_icons else fallback[idx].icon_key
            pages.append(
                StoryPageDTO(
                    page_number=idx + 1,
                    english_text=item.english_text.strip()[:60] or fallback[idx].english_text,
                    highlight_word=item.highlight_word.strip().lower()
                    or fallback[idx].highlight_word,
                    icon_key=icon,
                    accent_color=colors[idx % len(colors)],
                )
            )
        return pages


_LIVING_ROOM_EN_LABELS_ZH: dict[str, str] = {
    "living_room_en_tpr": "客厅动作听指令",
    "living_room_en_wakeup": "早安伸懒腰",
    "living_room_en_brush": "刷牙洗脸歌",
    "living_room_en_hat": "神奇穿戴 Put On",
    "living_room_en_picnic": "野餐篮里少了谁",
    "living_room_en_fruit": "水果篮点名会",
    "living_room_en_milk": "干杯喝牛奶",
    "living_room_en_more": "礼貌用语 Please",
    "living_room_en_frog": "手指小青蛙",
    "living_room_en_bear": "大棕熊咚咚走",
    "living_room_en_bird": "小鸟飞与定格",
    "living_room_en_red_blue": "红蓝寻宝侦探",
    "living_room_en_box": "玩具藏猫猫 In/On",
    "living_room_en_body": "摸鼻子拍拍手",
    "living_room_en_clap_chant": "拍手挥手歌谣",
    "living_room_en_duck_chant": "小黄鸭手指谣",
    "living_room_en_bus_chant": "小巴士转轮子",
    "living_room_en_star": "晚安小星星谣",
    "living_room_en_goodnight": "给玩具道晚安",
    "living_room_en_cat_pet": "轻抚小猫咪",
}


class ParentCopilotAgent:
    """Synthesizes 30-second battle report & 3 real-world dinner-table follow-ups for parents."""

    def __init__(self, gateway: LLMGateway) -> None:
        self._gateway = gateway

    def generate_report(
        self,
        child: ChildProfile,
        practiced_skills: list[str],
        struggled_skills: list[str],
        english_words: list[str],
    ) -> ParentReport:
        today_str = app_today().isoformat()
        skill_names = [MATH_SKILL_TITLES_ZH.get(s, s) for s in practiced_skills]
        struggle_names = [MATH_SKILL_TITLES_ZH.get(s, s) for s in struggled_skills]
        word_notes = [
            f"{w}（{VOCAB_BY_ID[w].parent_note_zh}）"
            if w in VOCAB_BY_ID
            else _LIVING_ROOM_EN_LABELS_ZH.get(
                w, "客厅英语实景互动" if w.startswith("living_room_en_") else w
            )
            for w in english_words[:4]
        ]
        sample_dinner_word = next((w for w in english_words if w in VOCAB_BY_ID), "apple")

        if skill_names and word_notes:
            headline = f"{child.display_name}今日完成数学与英语双科微闯关，表现很棒！"
        elif skill_names:
            headline = f"{child.display_name}今日完成数学思维专训，算理直觉越来越稳！"
        elif word_notes:
            headline = f"{child.display_name}今日完成英语听说专训，小耳朵越来越灵！"
        else:
            headline = f"{child.display_name}今日完成了开心启蒙探索，专注力表现很棒！"

        default_strengths: list[str] = []
        if skill_names:
            default_strengths.append(f"顺利体验了数学【{'、'.join(skill_names[:2])}】")
        if word_notes:
            default_strengths.append(f"磨耳朵并接触了英语词：{', '.join(word_notes)}")
        if not default_strengths:
            default_strengths.append("保持了轻松积极的探索状态与手眼协调互动")

        default_report = ParentReport(
            child_id=child.id,
            report_date=today_str,
            summary_headline=headline,
            strengths=default_strengths,
            focus_points=(
                [f"【{struggle_names[0]}】今天借助了图形提示，建议生活中用实物再摆一摆"]
                if struggle_names
                else ["节奏轻松自然，顺着孩子兴趣每天玩一会儿就好"]
            ),
            dinner_table_prompts=[
                "🍽️ 晚饭摆碗筷时：请孩子帮忙数一数全家一共需要几双筷子、还差几把勺子（具象分合数感）。",
                f"🍎 吃水果或收拾玩具时：指着对应颜色实物自然说出英文（如 {sample_dinner_word}），跟孩子击掌，不考中文意思。",
                "🤖 睡前闲聊 1 分钟：让孩子把今天发现的小规律或小故事讲给爸妈听（费曼输出）。",
            ],
        )

        sys_prompt = (
            "你是家庭教育副驾驶智能体。请把孩子今天的学习记录浓缩成给父母看的30秒极简战报，"
            "最重要是给出3条今晚在餐桌、散步或陪姐弟玩时能顺口聊的零压力实景互动建议（简体中文）。"
        )
        usr_prompt = (
            f"孩子：{child.display_name}（{child.age_years}岁，模式：{child.mode}）。"
            f"今日练习数学：{skill_names or '未涉及'}；曾卡壳项：{struggle_names or '无'}；今日英语词：{word_notes or '未涉及'}。"
        )
        llm_res = self._gateway.complete_structured(
            tier="fast",
            system_prompt=sys_prompt,
            user_prompt=usr_prompt,
            response_model=_ParentReportSchema,
        )
        if llm_res is None:
            return default_report

        return ParentReport(
            child_id=child.id,
            report_date=today_str,
            summary_headline=llm_res.summary_headline,
            strengths=llm_res.strengths,
            focus_points=llm_res.focus_points,
            dinner_table_prompts=llm_res.dinner_table_prompts,
        )

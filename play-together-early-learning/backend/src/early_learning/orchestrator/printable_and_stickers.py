"""Storybook Drawing Studio persistence and printable A4 worksheet builder."""

from __future__ import annotations

import base64
import hashlib
import uuid
from pathlib import Path

from early_learning.agents.tutor_agents import PlannerAgent
from early_learning.artwork import DrawingCreationError, save_user_drawing_file
from early_learning.artwork import remove_owned_drawing_file as remove_owned_drawing_file
from early_learning.curriculum.catalog import VOCAB_BY_ID
from early_learning.english_engine.vocabulary import select_i_plus_one_words
from early_learning.math_engine.generator import build_problem
from early_learning.orchestrator.models import (
    PrintableAnswerItem,
    PrintableMathItem,
    PrintableSubject,
    PrintableWorksheetDTO,
)
from pydantic import BaseModel
from qinzi_hub.domain.models import EarnedSticker, LearningAttempt
from qinzi_hub.domain.spaced_repetition import prioritized_english_review_ids
from qinzi_hub.gateway.image_studio import ImageRenderResult
from qinzi_hub.gateway.llm_gateway import LLMGateway
from qinzi_hub.repository.sqlite_repo import LearnerRepository
from qinzi_hub.safety.guardrails import sanitize_magic_canvas_prompt
from qinzi_hub.time_utils import app_now, app_today

_IRREGULAR_PLURALS = {
    "fish": "fish",
    "fox": "foxes",
    "bus": "buses",
    "box": "boxes",
    "strawberry": "strawberries",
}
_MAX_SKETCH_BYTES = 5 * 1024 * 1024
_PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
_ALLOWED_IMAGE_DATA_HEADERS = frozenset({"data:image/png;base64", "data:image/webp;base64"})


def _pluralize_noun(noun: str, qty: int) -> str:
    if qty == 1 or not noun:
        return noun
    if noun in _IRREGULAR_PLURALS:
        return _IRREGULAR_PLURALS[noun]
    if len(noun) >= 2 and noun.endswith("y") and noun[-2] not in "aeiou":
        return f"{noun[:-1]}ies"
    return f"{noun}s"


class _EnglishCaptionSchema(BaseModel):
    simple_english_sentence: str


def _decode_image_data_url(
    data_url: str, *, require_png: bool = False
) -> bytes | None:
    if not data_url or "," not in data_url:
        return None
    header, encoded = data_url.split(",", 1)
    norm_header = header.strip().lower()
    if require_png:
        if norm_header != "data:image/png;base64":
            return None
    elif norm_header not in _ALLOWED_IMAGE_DATA_HEADERS:
        return None
    if len(encoded) > (_MAX_SKETCH_BYTES * 4) // 3 + 64:
        return None
    try:
        raw = base64.b64decode(encoded, validate=True)
    except ValueError:
        return None
    if not raw or len(raw) > _MAX_SKETCH_BYTES:
        return None
    if require_png and not raw.startswith(_PNG_SIGNATURE):
        return None
    return raw


def _decode_png_data_url(data_url: str) -> bytes | None:
    return _decode_image_data_url(data_url, require_png=True)


def _translate_idea_to_kid_english(gateway: LLMGateway, raw_idea: str) -> str:
    cleaned = raw_idea.strip()[:120]
    if cleaned.isascii():
        return cleaned
    res = gateway.complete_structured(
        tier="fast",
        system_prompt=(
            "Translate the child's drawing idea into ONE short, vivid, joyful English sentence "
            "(5 to 12 simple words) suitable for a 6-year-old learning English. Output JSON only."
        ),
        user_prompt=cleaned,
        response_model=_EnglishCaptionSchema,
    )
    return res.simple_english_sentence.strip() if res else "a happy colorful storybook scene"


def mint_magic_sticker(
    repo: LearnerRepository,
    gateway: LLMGateway,
    *,
    user_id: str,
    child_id: str,
    number_word: str = "two",
    color_word: str = "yellow",
    noun_word: str = "duck",
    prep_phrase: str = "",
    custom_idea: str = "",
    sketch_data_url: str = "",
    drawings_dir: Path | None = None,
) -> EarnedSticker:
    """Render a watercolor picture-book artwork (from sketch via sunburst or prompt via flare)."""
    _ = repo.get_child(user_id, child_id)
    qty_map = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5}
    qty = qty_map.get(number_word.lower().strip(), 1)
    base_noun = noun_word.lower().strip()

    if custom_idea.strip():
        phrase = _translate_idea_to_kid_english(gateway, custom_idea)
    else:
        plural_noun = _pluralize_noun(base_noun, qty)
        parts = [number_word.lower().strip(), color_word.lower().strip(), plural_noun]
        if prep_phrase.strip():
            parts.append(prep_phrase.strip().lower())
        phrase = " ".join(parts)

    sticker_id = f"stk-{uuid.uuid4().hex[:8]}"
    sketch_bytes = _decode_png_data_url(sketch_data_url)
    sketch_url: str | None = None

    safe_prompt = sanitize_magic_canvas_prompt(
        phrase, "", "", "", has_child_sketch=sketch_bytes is not None
    )

    render_fn = getattr(gateway, "render_drawing", None)
    if callable(render_fn):
        render_res: ImageRenderResult = render_fn(safe_prompt, sketch_png_bytes=sketch_bytes)
    else:
        raw_url = gateway.generate_sticker_data_url(safe_prompt)
        raw_bytes = _decode_image_data_url(raw_url or "", require_png=False)
        render_res = ImageRenderResult(image_bytes=raw_bytes, ext="png", model_used="fallback")

    saved_url: str | None = None
    if render_res.image_bytes is not None:
        if drawings_dir is not None:
            _, saved_url = save_user_drawing_file(
                drawings_dir,
                user_id=user_id,
                filename=f"{sticker_id}.{render_res.ext}",
                content=render_res.image_bytes,
            )
        else:
            b64_str = base64.b64encode(render_res.image_bytes).decode("ascii")
            saved_url = f"data:image/{render_res.ext};base64,{b64_str}"
    elif gateway.get_budget_summary().configured_slots:
        raise DrawingCreationError(render_res.error_detail or "AI 绘本画师正忙，请重试一次")

    if sketch_bytes and drawings_dir is not None:
        _, sketch_url = save_user_drawing_file(
            drawings_dir, user_id=user_id, filename=f"{sticker_id}-sketch.png", content=sketch_bytes
        )

    color_vocab = VOCAB_BY_ID.get(color_word.lower().strip())
    noun_vocab = VOCAB_BY_ID.get(base_noun)
    sticker = EarnedSticker(
        id=sticker_id,
        child_id=child_id,
        english_phrase=phrase,
        icon_key=noun_vocab.icon_key if noun_vocab else "star",
        color_hex=color_vocab.color_hex if color_vocab else "#F59E0B",
        quantity=qty,
        image_url=saved_url,
        sketch_url=sketch_url,
        model_used=render_res.model_used,
        created_at=app_now().isoformat(timespec="seconds"),
    )
    repo.save_sticker(user_id, sticker)
    repo.record_attempt(
        user_id,
        LearningAttempt(
            child_id=child_id,
            domain="ai_literacy",
            skill_id="magic_canvas_prompting",
            correct=True,
            attempt_number=1,
        ),
    )
    return sticker


def create_printable_worksheet(
    repo: LearnerRepository,
    planner: PlannerAgent,
    user_id: str,
    child_id: str,
    *,
    seed: int | None = None,
    subject: PrintableSubject = "both",
) -> PrintableWorksheetDTO:
    """Assemble structured A4 math & English exercises for offline paper practice."""
    child = repo.get_child(user_id, child_id)
    mastery = repo.list_mastery(user_id, child_id)
    math_count = 0 if subject == "english" else 6 if subject == "math" else 4
    english_count = 0 if subject == "math" else 6 if subject == "english" else 4
    skills = (
        planner.select_today_math_skills(child.math_stage, mastery, count=math_count)
        if math_count
        else []
    )
    math_items: list[PrintableMathItem] = []
    today = app_today()
    day_seed = today.toordinal() if seed is None else seed
    child_seed = day_seed + int.from_bytes(hashlib.sha256(child_id.encode()).digest()[:4])
    answers: list[PrintableAnswerItem] = []
    for idx, sid in enumerate(skills):
        # Pattern train isn't representable by simple count_a/count_b rows on paper; use subitize_5
        printable_sid = "subitize_5" if sid == "pattern_ab" else sid
        prob = build_problem(printable_sid, difficulty=1, seed=child_seed + idx * 17)
        spec = prob.visual_spec
        if spec.kind == "number_line":
            cnt_a = max(1, spec.line_start)
            cnt_b = abs(spec.line_delta)
        elif spec.kind == "mini_shop":
            cnt_a = max(1, spec.shop_price)
            cnt_b = spec.shop_paid
        elif spec.kind == "number_bond" and prob.skill_id in ("add_sub_10", "break_ten_sub"):
            cnt_a = spec.whole
            cnt_b = 0
        else:
            cnt_a = spec.primary_count or spec.part_a or spec.left_count or spec.left_total or 3
            cnt_b = spec.secondary_count or spec.right_count or spec.right_known or 0
        answers.append(
            PrintableAnswerItem(
                index=idx + 1,
                section="math",
                label=prob.equation_display or prob.prompt_zh,
                answer=prob.expected_answer,
                hint_zh=prob.socratic_hints[0] if prob.socratic_hints else "数一数，再想一想",
            )
        )
        math_items.append(
            PrintableMathItem(
                prompt_zh=prob.prompt_zh,
                equation_display=prob.equation_display,
                icon_key=spec.icon_key,
                count_a=cnt_a,
                count_b=cnt_b,
            )
        )

    known = {m.skill_id for m in mastery if m.domain == "english" and m.level >= 1}
    due_words = prioritized_english_review_ids(mastery, allowed_vocab_ids=VOCAB_BY_ID, as_of=today)
    words = (
        select_i_plus_one_words(
            known,
            stage=child.english_stage,
            count=english_count,
            seed=child_seed,
            due_word_ids=due_words,
        ).target_words
        if english_count
        else []
    )
    answers.extend(
        PrintableAnswerItem(
            index=idx + 1,
            section="english",
            label=w.word,
            answer=VOCAB_BY_ID[w.id].parent_note_zh,
            hint_zh=w.phonics_sound,
        )
        for idx, w in enumerate(words)
    )
    return PrintableWorksheetDTO(
        child_name=child.display_name,
        age_years=child.age_years,
        generated_date=today.isoformat(),
        math_stage=child.math_stage,
        english_stage=child.english_stage,
        math_items=math_items,
        english_items=words,
        seed=day_seed,
        subject=subject,
        answer_key=answers,
        offline_game_tip_zh=(
            "💡 纸面亲子玩法：先让孩子用手指点着图案大声数数、涂上喜欢的颜色，"
            "英语卡片由爸妈念单词、孩子用彩笔连线，不考中文默写！"
        ),
    )

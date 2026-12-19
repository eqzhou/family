"""Storybook Drawing Studio persistence and printable A4 worksheet builder."""

from __future__ import annotations

import base64
import uuid
from pathlib import Path

from early_learning.artwork import DrawingCreationError, save_user_drawing_file
from early_learning.artwork import remove_owned_drawing_file as remove_owned_drawing_file
from early_learning.curriculum.catalog import VOCAB_BY_ID
from early_learning.orchestrator.printable_builder import (
    create_printable_worksheet as create_printable_worksheet,
)
from pydantic import BaseModel
from qinzi_hub.domain.models import EarnedSticker, LearningAttempt
from qinzi_hub.gateway.image_studio import ImageRenderResult
from qinzi_hub.gateway.llm_gateway import LLMGateway
from qinzi_hub.repository.sqlite_repo import LearnerRepository
from qinzi_hub.safety.guardrails import sanitize_magic_canvas_prompt
from qinzi_hub.time_utils import app_now

_IRREGULAR_PLURALS = {
    "fish": "fish",
    "fox": "foxes",
    "bus": "buses",
    "box": "boxes",
    "strawberry": "strawberries",
    "foot": "feet",
    "tooth": "teeth",
}
_MAX_SKETCH_BYTES = 5 * 1024 * 1024
_PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
_ALLOWED_IMAGE_DATA_HEADERS = frozenset({"data:image/png;base64", "data:image/webp;base64"})


def _pluralize_noun(noun: str, qty: int) -> str:
    if qty == 1 or not noun:
        return noun
    if noun in _IRREGULAR_PLURALS:
        return _IRREGULAR_PLURALS[noun]
    if noun.endswith(("s", "x", "z", "ch", "sh")):
        return f"{noun}es"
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
    if norm_header == "data:image/png;base64" and not raw.startswith(_PNG_SIGNATURE):
        return None
    if norm_header == "data:image/webp;base64" and not (
        len(raw) >= 12 and raw[:4] == b"RIFF" and raw[8:12] == b"WEBP"
    ):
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
    style: str = "watercolor",
    drawings_dir: Path | None = None,
) -> EarnedSticker:
    """Render a picture-book artwork (from sketch via edit or prompt via t2i) in 5 styles."""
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
        phrase, "", "", "", has_child_sketch=sketch_bytes is not None, style=style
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
    model_tag = render_res.model_used
    if style and style != "watercolor" and model_tag:
        model_tag = f"{model_tag}:{style}"
    sticker = EarnedSticker(
        id=sticker_id,
        child_id=child_id,
        english_phrase=phrase,
        icon_key=noun_vocab.icon_key if noun_vocab else "star",
        color_hex=color_vocab.color_hex if color_vocab else "#F59E0B",
        quantity=qty,
        image_url=saved_url,
        sketch_url=sketch_url,
        model_used=model_tag,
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

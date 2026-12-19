"""Magic Drawing Book helpers: free raw sketch save, AI coloring line-art, and restyling."""

from __future__ import annotations

import base64
import uuid
from pathlib import Path

from early_learning.artwork import (
    DrawingCreationError,
    resolve_user_drawing_path,
    save_user_drawing_file,
)
from early_learning.orchestrator.printable_and_stickers import (
    _decode_image_data_url,
    _decode_png_data_url,
    _translate_idea_to_kid_english,
)
from qinzi_hub.domain.models import EarnedSticker
from qinzi_hub.gateway.image_studio import ImageRenderResult
from qinzi_hub.gateway.llm_gateway import LLMGateway
from qinzi_hub.repository.sqlite_repo import LearnerRepository
from qinzi_hub.safety.guardrails import (
    sanitize_coloring_lineart_prompt,
    sanitize_magic_canvas_prompt,
)
from qinzi_hub.time_utils import app_now


def save_raw_sketch_sticker(
    repo: LearnerRepository,
    *,
    user_id: str,
    child_id: str,
    sketch_data_url: str,
    caption: str = "",
    client_request_id: str = "",
    drawings_dir: Path | None,
) -> tuple[EarnedSticker, str]:
    """Save a child's raw hand-drawn sketch straight into their gallery without calling AI."""
    _ = repo.get_child(user_id, child_id)
    sketch_bytes = _decode_png_data_url(sketch_data_url)
    if sketch_bytes is None:
        raise ValueError("手绘图片无效或超过 5MB 上限")

    clean_req = "".join(ch for ch in client_request_id.strip() if ch.isalnum() or ch in "-_")[:32]
    sticker_id = f"stk-{uuid.uuid4().hex[:8]}"
    sketch_url: str | None = None
    if drawings_dir is not None:
        _, sketch_url = save_user_drawing_file(
            drawings_dir,
            user_id=user_id,
            filename=f"{sticker_id}-sketch.png",
            content=sketch_bytes,
        )
    else:
        b64 = base64.b64encode(sketch_bytes).decode("ascii")
        sketch_url = f"data:image/png;base64,{b64}"

    phrase = caption.strip()[:120] or "my happy hand drawing"
    sticker = EarnedSticker(
        id=sticker_id,
        child_id=child_id,
        english_phrase=phrase,
        icon_key="star",
        color_hex="#F59E0B",
        quantity=1,
        image_url=None,
        sketch_url=sketch_url,
        model_used="hand-drawn",
        created_at=app_now().isoformat(timespec="seconds"),
    )
    try:
        repo.save_sticker(user_id, sticker)
    except Exception:
        if drawings_dir is not None and sketch_url and sketch_url.startswith("/api/drawings/"):
            from early_learning.artwork import remove_owned_drawing_file

            remove_owned_drawing_file(drawings_dir, sketch_url, user_id=user_id)
        raise
    idemp_key = f"sketch:{clean_req}" if clean_req else f"sketch:{sticker_id}"
    return sticker, idemp_key


def generate_coloring_lineart(
    gateway: LLMGateway,
    *,
    user_id: str,
    idea: str,
    drawings_dir: Path | None,
) -> dict[str, str]:
    """Generate a crisp black-and-white kids' coloring outline for online coloring or A4 print."""
    cleaned_idea = idea.strip()[:120]
    if not cleaned_idea:
        raise ValueError("请先说一句话或输入想涂色的主题哦")
    english_idea = _translate_idea_to_kid_english(gateway, cleaned_idea)
    prompt = sanitize_coloring_lineart_prompt(english_idea)

    render_fn = getattr(gateway, "render_drawing", None)
    if callable(render_fn):
        res: ImageRenderResult = render_fn(prompt, sketch_png_bytes=None)
    else:
        raw_url = gateway.generate_sticker_data_url(prompt)
        raw_bytes = _decode_image_data_url(raw_url or "", require_png=False)
        res = ImageRenderResult(image_bytes=raw_bytes, ext="png", model_used="fallback")

    if res.image_bytes is None:
        if gateway.get_budget_summary().configured_slots:
            raise DrawingCreationError(res.error_detail or "AI 线稿画师正忙，请重试一次")
        return {"image_url": "", "idea_zh": cleaned_idea, "idea_en": english_idea, "prompt": prompt}

    if drawings_dir is not None:
        lineart_id = f"lineart-{uuid.uuid4().hex[:8]}"
        _, saved_url = save_user_drawing_file(
            drawings_dir,
            user_id=user_id,
            filename=f"{lineart_id}.{res.ext}",
            content=res.image_bytes,
        )
    else:
        b64 = base64.b64encode(res.image_bytes).decode("ascii")
        saved_url = f"data:image/{res.ext};base64,{b64}"

    return {"image_url": saved_url, "idea_zh": cleaned_idea, "idea_en": english_idea, "prompt": prompt}


def _read_owned_drawing_bytes(
    drawings_dir: Path | None,
    url: str | None,
    *,
    user_id: str,
    allow_legacy_root: bool,
) -> bytes | None:
    if not url:
        return None
    if url.startswith("data:image/"):
        return _decode_image_data_url(url, require_png=False)
    if drawings_dir is None or not url.startswith("/api/drawings/"):
        return None
    filename = url.removeprefix("/api/drawings/").split("?", 1)[0].strip()
    try:
        path = resolve_user_drawing_path(
            drawings_dir,
            user_id=user_id,
            filename=filename,
            allow_legacy_root_fallback=allow_legacy_root,
        )
    except (ValueError, OSError):
        return None
    if path is None:
        return None
    try:
        return path.read_bytes()
    except OSError:
        return None


def restyle_existing_sticker(
    repo: LearnerRepository,
    gateway: LLMGateway,
    *,
    user_id: str,
    child_id: str,
    sticker_id: str,
    style: str,
    drawings_dir: Path | None,
    allow_legacy_root: bool = False,
) -> EarnedSticker:
    """Re-transform an existing artwork's saved sketch (or art) into a brand-new illustration style."""
    get_fn = getattr(repo, "get_sticker", None)
    original = (
        get_fn(user_id, child_id, sticker_id)
        if callable(get_fn)
        else next((s for s in repo.list_stickers(user_id, child_id) if s.id == sticker_id), None)
    )
    if original is None:
        raise KeyError("未找到该画作")

    source_url = original.sketch_url or original.image_url
    source_bytes = _read_owned_drawing_bytes(
        drawings_dir,
        source_url,
        user_id=user_id,
        allow_legacy_root=allow_legacy_root,
    )
    safe_prompt = sanitize_magic_canvas_prompt(
        original.english_phrase,
        "",
        "",
        "",
        has_child_sketch=source_bytes is not None,
        style=style,
    )

    render_fn = getattr(gateway, "render_drawing", None)
    if callable(render_fn):
        res: ImageRenderResult = render_fn(safe_prompt, sketch_png_bytes=source_bytes)
    else:
        raw_url = gateway.generate_sticker_data_url(safe_prompt)
        raw_bytes = _decode_image_data_url(raw_url or "", require_png=False)
        res = ImageRenderResult(image_bytes=raw_bytes, ext="png", model_used="fallback")

    if res.image_bytes is None:
        raise DrawingCreationError(res.error_detail or "换画风重绘失败，请稍后重试")

    new_id = f"stk-{uuid.uuid4().hex[:8]}"
    if drawings_dir is not None:
        _, saved_url = save_user_drawing_file(
            drawings_dir,
            user_id=user_id,
            filename=f"{new_id}.{res.ext}",
            content=res.image_bytes,
        )
    else:
        b64 = base64.b64encode(res.image_bytes).decode("ascii")
        saved_url = f"data:image/{res.ext};base64,{b64}"

    model_tag = f"{res.model_used}:{style}" if res.model_used else style
    sticker = EarnedSticker(
        id=new_id,
        child_id=child_id,
        english_phrase=original.english_phrase,
        icon_key=original.icon_key,
        color_hex=original.color_hex,
        quantity=original.quantity,
        image_url=saved_url,
        sketch_url=original.sketch_url,
        audio_url=None,
        model_used=model_tag,
        created_at=app_now().isoformat(timespec="seconds"),
    )
    try:
        repo.save_sticker(user_id, sticker)
    except Exception:
        if drawings_dir is not None and saved_url and saved_url.startswith("/api/drawings/"):
            from early_learning.artwork import remove_owned_drawing_file

            remove_owned_drawing_file(drawings_dir, saved_url, user_id=user_id)
        raise
    return sticker

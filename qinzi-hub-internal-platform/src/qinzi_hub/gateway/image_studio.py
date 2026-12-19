"""Dedicated OpenAI GPT-Image 2.6 studio supporting flare (T2I), sunburst (Edit), and 4-key sharding."""

from __future__ import annotations

import base64
from dataclasses import dataclass
from typing import Literal

from openai import APIConnectionError, APIStatusError, APITimeoutError, OpenAI
from qinzi_hub.gateway.env_slots import KeySlot


@dataclass(frozen=True, slots=True)
class ImageRenderResult:
    """Explicit result from image generation or sketch transformation."""

    image_bytes: bytes | None
    ext: Literal["webp", "png"] = "webp"
    model_used: str = ""
    slot_index: int = 0
    error_detail: str = ""

    @property
    def png_bytes(self) -> bytes | None:
        return self.image_bytes


def _sniff_image_mime(image_bytes: bytes) -> tuple[str, str]:
    if image_bytes.startswith(b"RIFF") and b"WEBP" in image_bytes[:16]:
        return "reference.webp", "image/webp"
    if image_bytes.startswith(b"\xff\xd8\xff"):
        return "reference.jpg", "image/jpeg"
    return "child_sketch.png", "image/png"


def render_storybook_image(
    *,
    ordered_slots: list[tuple[int, KeySlot]],
    prompt: str,
    primary_t2i_model: str = "gpt-image-2.6-flare",
    primary_edit_model: str = "gpt-image-2.6-sunburst",
    sketch_png_bytes: bytes | None = None,
    slot_offset: int = 0,
    output_format: Literal["webp", "png"] = "webp",
) -> ImageRenderResult:
    """Invoke OpenAI /v1/images/generations or /v1/images/edits with 90s timeout and slot sharding."""
    if not ordered_slots:
        return ImageRenderResult(image_bytes=None, error_detail="未配置可用的 OpenAI API 密钥槽位")

    total = len(ordered_slots)
    sharded_slots = [ordered_slots[(slot_offset + i) % total] for i in range(total)]

    candidates: list[str] = []
    model_pool = (
        (primary_edit_model, "gpt-image-2.6-sunburst", "gpt-image-2.5-sunburst", "gpt-image-2")
        if sketch_png_bytes
        else (primary_t2i_model, "gpt-image-2.6-flare", "gpt-image-2.5-flare", "gpt-image-2")
    )
    for m in model_pool:
        if m and m not in candidates:
            candidates.append(m)

    edit_filename, edit_mime = _sniff_image_mime(sketch_png_bytes) if sketch_png_bytes else ("", "")
    last_error = "生图服务暂未返回图像"
    for slot_idx, slot in sharded_slots:
        with OpenAI(
            api_key=slot.api_key,
            base_url=slot.base_url,
            timeout=90.0,
            max_retries=1,
        ) as client:
            for model_name in candidates:
                try:
                    common_kwargs: dict[str, object] = {
                        "model": model_name,
                        "prompt": prompt,
                        "size": "1024x1024",
                        "output_format": output_format,
                    }
                    if output_format == "webp":
                        common_kwargs["output_compression"] = 85

                    if sketch_png_bytes:
                        resp = client.images.edit(
                            image=(edit_filename, sketch_png_bytes, edit_mime),
                            **common_kwargs,  # type: ignore[arg-type]
                        )
                    else:
                        resp = client.images.generate(**common_kwargs)  # type: ignore[arg-type]

                    first = resp.data[0] if resp.data else None
                    b64_data = getattr(first, "b64_json", None)
                    if b64_data:
                        return ImageRenderResult(
                            image_bytes=base64.b64decode(b64_data),
                            ext=output_format,
                            model_used=model_name,
                            slot_index=slot_idx,
                        )
                except (APITimeoutError, APIConnectionError) as exc:
                    last_error = f"网络或生成超时 ({type(exc).__name__})"
                    break
                except APIStatusError as exc:
                    last_error = f"模型 {model_name} 返回 HTTP {exc.status_code}"
                    if exc.status_code in (401, 403, 429):
                        break
                    continue
                except (RuntimeError, ValueError) as exc:
                    last_error = f"图像解码异常 ({type(exc).__name__})"
                    continue

    return ImageRenderResult(image_bytes=None, error_detail=last_error)


def generate_image(
    *,
    ordered_slots: list[tuple[int, KeySlot]],
    prompt: str,
    primary_t2i_model: str = "gpt-image-2.6-flare",
    slot_offset: int = 0,
    output_format: Literal["webp", "png"] = "webp",
) -> ImageRenderResult:
    """Text-to-image convenience wrapper over ``render_storybook_image``."""
    return render_storybook_image(
        ordered_slots=ordered_slots,
        prompt=prompt,
        primary_t2i_model=primary_t2i_model,
        sketch_png_bytes=None,
        slot_offset=slot_offset,
        output_format=output_format,
    )


def edit_image(
    *,
    ordered_slots: list[tuple[int, KeySlot]],
    prompt: str,
    reference_image_bytes: bytes,
    primary_edit_model: str = "gpt-image-2.6-sunburst",
    slot_offset: int = 0,
    output_format: Literal["webp", "png"] = "webp",
) -> ImageRenderResult:
    """Image-edit / character-reference lock convenience wrapper."""
    return render_storybook_image(
        ordered_slots=ordered_slots,
        prompt=prompt,
        primary_edit_model=primary_edit_model,
        sketch_png_bytes=reference_image_bytes,
        slot_offset=slot_offset,
        output_format=output_format,
    )

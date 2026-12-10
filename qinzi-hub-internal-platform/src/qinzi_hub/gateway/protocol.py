"""Gateway protocol contract and pure response/config parsing helpers."""

from __future__ import annotations

import math
from collections.abc import Callable
from typing import Protocol, TypeVar

from pydantic import BaseModel
from qinzi_hub.domain.models import BudgetSummary, ModelTier
from qinzi_hub.gateway.env_slots import KeySlot
from qinzi_hub.gateway.image_studio import ImageRenderResult

TModel = TypeVar("TModel", bound=BaseModel)

StructuredRunner = Callable[
    [KeySlot, ModelTier, str, str, type[BaseModel]], tuple[BaseModel, int, int]
]


class LLMGateway(Protocol):
    """Narrow interface used by all agents and speech endpoints."""

    def complete_structured(
        self,
        *,
        tier: ModelTier,
        system_prompt: str,
        user_prompt: str,
        response_model: type[TModel],
    ) -> TModel | None: ...

    def speak(
        self, text: str, *, voice: str = "marin", speed: float = 1.0, style: str = "auto"
    ) -> bytes | None: ...

    def transcribe(
        self, audio_bytes: bytes, *, filename: str = "speech.webm", language: str | None = None
    ) -> str | None: ...

    def generate_sticker_data_url(self, safe_prompt: str) -> str | None: ...

    def render_drawing(
        self,
        safe_prompt: str,
        *,
        sketch_png_bytes: bytes | None = None,
        slot_offset: int = 0,
    ) -> ImageRenderResult: ...

    def get_budget_summary(self) -> BudgetSummary: ...


def parse_daily_budget(raw: str | None) -> float:
    """Safely parse DAILY_BUDGET_USD (empty or invalid values default to 0 = unlimited)."""
    text = (raw or "").strip()
    if not text:
        return 0.0
    try:
        value = float(text)
        return max(0.0, value) if math.isfinite(value) else 0.0
    except ValueError:
        return 0.0


def strip_json_fences(content: str) -> str:
    """Remove optional ```json ... ``` markdown fences returned by OpenAI-compatible relays."""
    cleaned = content.strip()
    if cleaned.startswith("```"):
        lines = cleaned.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        return "\n".join(lines).strip()
    return cleaned


def dedupe_models(*names: str) -> list[str]:
    """Preserve order while removing empty or duplicate candidate model IDs."""
    out: list[str] = []
    for name in names:
        cleaned = name.strip()
        if cleaned and cleaned not in out:
            out.append(cleaned)
    return out

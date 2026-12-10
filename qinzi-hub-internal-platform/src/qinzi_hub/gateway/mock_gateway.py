"""Zero-network mock gateway for offline unit testing."""

from __future__ import annotations

import base64
from typing import TypeVar

from pydantic import BaseModel
from qinzi_hub.domain.models import BudgetSummary, ModelTier
from qinzi_hub.gateway.image_studio import ImageRenderResult

TModel = TypeVar("TModel", bound=BaseModel)


class DeterministicMockAdapter:
    """Zero-network adapter used in offline tests and deterministic fallback verification."""

    def complete_structured(
        self,
        *,
        tier: ModelTier,
        system_prompt: str,
        user_prompt: str,
        response_model: type[TModel],
    ) -> TModel | None:
        return None

    def speak(
        self, text: str, *, voice: str = "marin", speed: float = 1.0, style: str = "auto"
    ) -> bytes | None:
        _ = (text, voice, speed, style)
        return None

    def transcribe(
        self, audio_bytes: bytes, *, filename: str = "speech.webm", language: str | None = None
    ) -> str | None:
        _ = base64.b64encode(audio_bytes[:4])
        return None

    def generate_sticker_data_url(self, safe_prompt: str) -> str | None:
        return None

    def render_drawing(
        self,
        safe_prompt: str,
        *,
        sketch_png_bytes: bytes | None = None,
        slot_offset: int = 0,
    ) -> ImageRenderResult:
        _ = (safe_prompt, sketch_png_bytes, slot_offset)
        return ImageRenderResult(image_bytes=b"RIFFmockWEBP", ext="webp", model_used="mock-image")

    def get_budget_summary(self) -> BudgetSummary:
        return BudgetSummary(
            configured_slots=[],
            total_cost_usd=0.0,
            budget_limit_usd=3.00,
            over_budget=False,
            call_count=0,
            ai_live=False,
        )

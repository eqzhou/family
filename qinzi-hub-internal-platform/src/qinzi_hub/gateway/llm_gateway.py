"""Cost-aware multi-slot OpenAI gateway with narrow retries and graceful offline fallback."""

from __future__ import annotations

import base64
import math
import threading
import time
from datetime import date
from pathlib import Path

from openai import (
    APIConnectionError,
    APIStatusError,
    APITimeoutError,
    InternalServerError,
    OpenAI,
    RateLimitError,
)
from pydantic import ValidationError
from qinzi_hub.domain.models import BudgetSummary, CostRecord, CostTracker, ModelTier
from qinzi_hub.gateway.billing import MeteredGateway, record_charge
from qinzi_hub.gateway.env_slots import KeySlot, load_env_map, load_key_slots
from qinzi_hub.gateway.image_studio import ImageRenderResult, render_storybook_image
from qinzi_hub.gateway.protocol import (
    LLMGateway,
    StructuredRunner,
    TModel,
    dedupe_models,
    parse_daily_budget,
)
from qinzi_hub.gateway.structured_response import invoke_structured
from qinzi_hub.gateway.tts_styles import resolve_tts_instructions
from qinzi_hub.time_utils import app_today

__all__ = ["LLMGateway", "OpenAIAdapter", "StructuredRunner"]

_RETRYABLE = (APIConnectionError, APITimeoutError, RateLimitError, InternalServerError)

_PRICING_PER_1M: dict[str, tuple[float, float]] = {
    "fast": (0.25, 1.00),
    "reasoning": (2.50, 10.00),
}


class OpenAIAdapter(MeteredGateway):
    """Production OpenAI-compatible gateway supporting 1..4 slots and daily budget cutoff."""

    def __init__(
        self,
        *,
        env_path: Path | None = None,
        slots: list[KeySlot] | None = None,
        daily_budget_usd: float | None = None,
        structured_runner: StructuredRunner | None = None,
    ) -> None:
        env_map = load_env_map(env_path=env_path)
        self._slots = slots if slots is not None else load_key_slots(env_path=env_path)
        budget = (
            parse_daily_budget(str(daily_budget_usd))
            if daily_budget_usd is not None
            else parse_daily_budget(env_map.get("DAILY_BUDGET_USD"))
        )
        self._budget_limit_usd = budget
        self._tracker_date = app_today()
        self._tracker = CostTracker(budget_limit_usd=budget)
        self._fast_model = env_map.get("OPENAI_FAST_MODEL") or "gpt-5.4-mini"
        self._reasoning_model = env_map.get("OPENAI_REASONING_MODEL") or "gpt-5.4"
        self._tts_model = env_map.get("OPENAI_TTS_MODEL") or "gpt-4o-mini-tts-2025-12-15"
        self._stt_model = env_map.get("OPENAI_STT_MODEL") or "gpt-4o-mini-transcribe"
        self._image_model = env_map.get("OPENAI_IMAGE_MODEL") or "gpt-image-2.6-flare"
        self._image_edit_model = env_map.get("OPENAI_IMAGE_EDIT_MODEL") or "gpt-image-2.6-sunburst"
        self._enable_sticker_image = (
            env_map.get("ENABLE_AI_STICKER_IMAGE") or "true"
        ).lower() == "true"
        self._daily_images_created = 0
        self._active_index = 0
        self._structured_runner = structured_runner
        self._lock = threading.Lock()
        self._clients: dict[tuple[str, str], OpenAI] = {}

    def _current_tracker_locked(self) -> CostTracker:
        today = app_today()
        if today != self._tracker_date:
            self._tracker_date = today
            self._tracker = CostTracker(budget_limit_usd=self._budget_limit_usd)
            self._daily_images_created = 0
        return self._tracker

    def hydrate_daily_usage(
        self, cost_usd: float, image_calls: int = 0, *, on_date: date | None = None
    ) -> None:
        """Idempotently hydrate today's spend & image counters from persistent DB ledger."""
        safe_cost = float(cost_usd) if math.isfinite(cost_usd) and cost_usd > 0 else 0.0
        safe_images = max(0, int(image_calls))
        with self._lock:
            tracker = self._current_tracker_locked()
            if (on_date or app_today()) != self._tracker_date:
                return
            missing_usd = round(max(0.0, safe_cost - tracker.total_cost_usd), 6)
            if missing_usd > 0:
                self._tracker = tracker.add(
                    CostRecord(model="hydrated_daily_ledger", input_tokens=0, output_tokens=0, cost_usd=missing_usd)
                )
            self._daily_images_created = max(self._daily_images_created, safe_images)

    def _is_over_budget(self) -> bool:
        with self._lock:
            return self._current_tracker_locked().over_budget

    def _ordered_slots(self) -> list[tuple[int, KeySlot]]:
        if not self._slots:
            return []
        with self._lock:
            start_idx = self._active_index
        total = len(self._slots)
        return [
            (
                (start_idx + offset) % total,
                self._slots[(start_idx + offset) % total],
            )
            for offset in range(total)
        ]

    def _client_for(self, slot: KeySlot) -> OpenAI:
        key = (slot.api_key, slot.base_url)
        with self._lock:
            cached = self._clients.get(key)
            if cached is None:
                cached = OpenAI(
                    api_key=slot.api_key, base_url=slot.base_url, timeout=45.0, max_retries=0
                )
                self._clients[key] = cached
            return cached

    def _record_usage(
        self,
        model_name: str,
        tier: ModelTier,
        in_tokens: int,
        out_tokens: int,
        extra_usd: float = 0.0,
        slot_index: int | None = None,
    ) -> None:
        in_rate, out_rate = _PRICING_PER_1M[tier]
        cost = (in_tokens / 1_000_000) * in_rate + (out_tokens / 1_000_000) * out_rate + extra_usd
        record_charge(max(cost, 0.000015))
        with self._lock:
            tracker = self._current_tracker_locked()
            if slot_index is not None:
                self._active_index = slot_index
            self._tracker = tracker.add(
                CostRecord(
                    model=model_name,
                    input_tokens=in_tokens,
                    output_tokens=out_tokens,
                    cost_usd=max(cost, 0.000015),
                )
            )

    def complete_structured(
        self,
        *,
        tier: ModelTier,
        system_prompt: str,
        user_prompt: str,
        response_model: type[TModel],
    ) -> TModel | None:
        if not self._slots or self._is_over_budget():
            return None

        model_name = self._fast_model if tier == "fast" else self._reasoning_model
        for idx, slot in self._ordered_slots():
            for attempt in range(2):
                try:
                    if self._structured_runner is not None:
                        raw_obj, in_tok, out_tok = self._structured_runner(
                            slot, tier, system_prompt, user_prompt, response_model
                        )
                        self._record_usage(model_name, tier, in_tok, out_tok, slot_index=idx)
                        typed_obj = response_model.model_validate(raw_obj.model_dump())
                    else:
                        typed_obj, in_tok, out_tok = invoke_structured(
                            self._client_for(slot),
                            model_name,
                            system_prompt,
                            user_prompt,
                            response_model,
                            lambda i, o, idx=idx: self._record_usage(model_name, tier, i, o, slot_index=idx),
                        )
                    return typed_obj
                except _RETRYABLE:
                    if attempt == 0:
                        time.sleep(0.35)
                        continue
                    break
                except (APIStatusError, ValidationError, RuntimeError, ValueError):
                    break
        return None

    def speak_detailed(
        self, text: str, *, voice: str = "marin", speed: float = 1.0, style: str = "auto"
    ) -> tuple[bytes, bool] | None:
        """Synthesize speech trying expressive models on all healthy slots before legacy fallback."""
        if not self._slots or self._is_over_budget() or not text.strip():
            return None
        expressive_models = dedupe_models(self._tts_model, "gpt-4o-mini-tts")
        legacy_models = [
            m
            for m in ("tts-1-hd", "tts-1")
            if m not in expressive_models
        ]
        instructions = resolve_tts_instructions(text, style)
        dead_slots: set[int] = set()
        for model_group, is_expressive in ((expressive_models, True), (legacy_models, False)):
            for candidate_model in model_group:
                use_instructions = candidate_model.startswith("gpt-4o-mini-tts")
                for idx, slot in self._ordered_slots():
                    if idx in dead_slots:
                        continue
                    client = self._client_for(slot)
                    try:
                        kwargs: dict[str, object] = {
                            "model": candidate_model,
                            "voice": voice,
                            "input": text,
                            "speed": max(0.75, min(1.15, speed)),
                            "response_format": "mp3",
                        }
                        if use_instructions:
                            kwargs["instructions"] = instructions
                        resp = client.audio.speech.create(**kwargs)  # type: ignore[arg-type]
                        self._record_usage(
                            candidate_model, "fast", len(text), 0, extra_usd=0.0008, slot_index=idx
                        )
                        audio_bytes = resp.read()
                        if audio_bytes:
                            return audio_bytes, is_expressive and use_instructions
                    except APIStatusError as exc:
                        if exc.status_code in (401, 403, 429):
                            dead_slots.add(idx)
                        continue
                    except (APIConnectionError, APITimeoutError):
                        dead_slots.add(idx)
                        continue
                    except RuntimeError:
                        continue
        return None

    def speak(
        self, text: str, *, voice: str = "marin", speed: float = 1.0, style: str = "auto"
    ) -> bytes | None:
        result = self.speak_detailed(text, voice=voice, speed=speed, style=style)
        return result[0] if result is not None else None

    def transcribe(
        self, audio_bytes: bytes, *, filename: str = "speech.webm", language: str | None = None
    ) -> str | None:
        if not self._slots or self._is_over_budget() or not audio_bytes:
            return None
        stt_models = dedupe_models(self._stt_model, "whisper-1")
        for idx, slot in self._ordered_slots():
            client = self._client_for(slot)
            for candidate_model in stt_models:
                try:
                    kwargs: dict[str, object] = {
                        "model": candidate_model,
                        "file": (filename, audio_bytes),
                    }
                    if language:
                        kwargs["language"] = language
                    transcript = client.audio.transcriptions.create(**kwargs)  # type: ignore[arg-type]
                    self._record_usage(
                        candidate_model, "fast", 100, 20, extra_usd=0.0006, slot_index=idx
                    )
                    text = getattr(transcript, "text", "") or ""
                    if text.strip():
                        return text.strip()
                except APIStatusError as exc:
                    if exc.status_code in (401, 403, 429):
                        break
                    continue
                except (APIConnectionError, APITimeoutError):
                    break
                except RuntimeError:
                    continue
        return None

    def render_drawing(
        self,
        safe_prompt: str,
        *,
        sketch_png_bytes: bytes | None = None,
        slot_offset: int = 0,
    ) -> ImageRenderResult:
        if not self._enable_sticker_image:
            return ImageRenderResult(image_bytes=None, error_detail="AI 生图开关当前已关闭")
        if self._is_over_budget():
            return ImageRenderResult(image_bytes=None, error_detail="已达到配置的生图预算上限")

        res = render_storybook_image(
            ordered_slots=self._ordered_slots(),
            prompt=safe_prompt,
            primary_t2i_model=self._image_model,
            primary_edit_model=self._image_edit_model,
            sketch_png_bytes=sketch_png_bytes,
            slot_offset=slot_offset,
            output_format="webp",
        )
        if res.image_bytes is not None:
            with self._lock:
                self._daily_images_created += 1
            self._record_usage(
                res.model_used, "fast", 120, 0, extra_usd=0.03, slot_index=res.slot_index
            )
        return res

    def generate_sticker_data_url(self, safe_prompt: str) -> str | None:
        res = self.render_drawing(safe_prompt)
        if res.image_bytes is None:
            return None
        mime = "image/webp" if res.ext == "webp" else "image/png"
        return f"data:{mime};base64,{base64.b64encode(res.image_bytes).decode('ascii')}"

    def get_budget_summary(self) -> BudgetSummary:
        with self._lock:
            active_idx = self._active_index
            tracker = self._current_tracker_locked()
        summaries = [
            slot.masked_summary(active=(i == active_idx)) for i, slot in enumerate(self._slots)
        ]
        return BudgetSummary(
            configured_slots=summaries,
            total_cost_usd=tracker.total_cost_usd,
            budget_limit_usd=tracker.budget_limit_usd,
            over_budget=tracker.over_budget,
            call_count=len(tracker.records),
            ai_live=bool(self._slots) and not tracker.over_budget,
        )


from qinzi_hub.gateway.mock_gateway import DeterministicMockAdapter  # noqa: E402, F401

"""Cost-aware multi-slot OpenAI gateway with narrow retries and graceful offline fallback."""

from __future__ import annotations

import base64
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
from qinzi_hub.gateway.env_slots import KeySlot, load_env_map, load_key_slots
from qinzi_hub.gateway.image_studio import ImageRenderResult, render_storybook_image
from qinzi_hub.gateway.protocol import (
    LLMGateway,
    StructuredRunner,
    TModel,
    dedupe_models,
    parse_daily_budget,
    strip_json_fences,
)
from qinzi_hub.gateway.tts_styles import resolve_tts_instructions

__all__ = ["LLMGateway", "OpenAIAdapter", "StructuredRunner"]

_RETRYABLE = (APIConnectionError, APITimeoutError, RateLimitError, InternalServerError)

# Conservative per-1M-token USD estimates for budget protection
_PRICING_PER_1M: dict[str, tuple[float, float]] = {
    "fast": (0.25, 1.00),
    "reasoning": (2.50, 10.00),
}


class OpenAIAdapter:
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
        self._tracker_date = date.today()
        self._tracker = CostTracker(budget_limit_usd=budget)
        self._fast_model = env_map.get("OPENAI_FAST_MODEL") or "gpt-5.4-mini"
        self._reasoning_model = env_map.get("OPENAI_REASONING_MODEL") or "gpt-5.4"
        self._tts_model = env_map.get("OPENAI_TTS_MODEL") or "gpt-4o-mini-tts-2025-12-15"
        self._stt_model = env_map.get("OPENAI_STT_MODEL") or "gpt-4o-mini-transcribe"
        self._image_model = env_map.get("OPENAI_IMAGE_MODEL") or "gpt-image-2.6-flare"
        self._image_edit_model = env_map.get("OPENAI_IMAGE_EDIT_MODEL") or "gpt-image-2.6-sunburst"
        self._enable_sticker_image = (
            (env_map.get("ENABLE_AI_STICKER_IMAGE") or "true").lower() == "true"
        )
        self._daily_images_created = 0
        self._active_index = 0
        self._structured_runner = structured_runner
        self._lock = threading.Lock()
        self._clients: dict[tuple[str, str], OpenAI] = {}

    def _current_tracker_locked(self) -> CostTracker:
        today = date.today()
        if today != self._tracker_date:
            self._tracker_date = today
            self._tracker = CostTracker(budget_limit_usd=self._budget_limit_usd)
            self._daily_images_created = 0
        return self._tracker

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

    def _invoke_structured_sdk(
        self,
        slot: KeySlot,
        tier: ModelTier,
        system_prompt: str,
        user_prompt: str,
        response_model: type[TModel],
    ) -> tuple[TModel, int, int]:
        model_name = self._fast_model if tier == "fast" else self._reasoning_model
        client = self._client_for(slot)
        try:
            parsed_resp = client.chat.completions.parse(
                model=model_name,
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ],
                response_format=response_model,
                temperature=0.6,
            )
            parsed_obj = parsed_resp.choices[0].message.parsed
            if parsed_obj is not None:
                usage = parsed_resp.usage
                return (
                    parsed_obj,
                    usage.prompt_tokens if usage else 250,
                    usage.completion_tokens if usage else 120,
                )
        except (APIStatusError, ValidationError, ValueError):
            # Relay compatibility fallback: use plain JSON response + Pydantic validation
            pass

        schema_hint = f"\n请严格只输出符合该 JSON Schema 的单个 JSON 对象：{response_model.model_json_schema()}"
        raw_resp = client.chat.completions.create(
            model=model_name,
            messages=[
                {"role": "system", "content": system_prompt + schema_hint},
                {"role": "user", "content": user_prompt},
            ],
            response_format={"type": "json_object"},
            temperature=0.5,
        )
        content = strip_json_fences(raw_resp.choices[0].message.content or "{}")
        validated = response_model.model_validate_json(content)
        usage = raw_resp.usage
        return (
            validated,
            usage.prompt_tokens if usage else 250,
            usage.completion_tokens if usage else 120,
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
                        typed_obj = response_model.model_validate(raw_obj.model_dump())
                    else:
                        typed_obj, in_tok, out_tok = self._invoke_structured_sdk(
                            slot, tier, system_prompt, user_prompt, response_model
                        )
                    self._record_usage(model_name, tier, in_tok, out_tok, slot_index=idx)
                    return typed_obj
                except _RETRYABLE:
                    if attempt == 0:
                        time.sleep(0.35)
                        continue
                    break
                except (APIStatusError, ValidationError, RuntimeError, ValueError):
                    break
        return None

    def speak(
        self, text: str, *, voice: str = "marin", speed: float = 1.0, style: str = "auto"
    ) -> bytes | None:
        if not self._slots or self._is_over_budget() or not text.strip():
            return None
        tts_models = dedupe_models(self._tts_model, "gpt-4o-mini-tts", "tts-1-hd", "tts-1")
        instructions = resolve_tts_instructions(text, style)
        for idx, slot in self._ordered_slots():
            client = self._client_for(slot)
            for candidate_model in tts_models:
                try:
                    kwargs: dict[str, object] = {
                        "model": candidate_model,
                        "voice": voice,
                        "input": text,
                        "speed": max(0.75, min(1.15, speed)),
                        "response_format": "mp3",
                    }
                    if candidate_model.startswith("gpt-4o-mini-tts"):
                        kwargs["instructions"] = instructions
                    resp = client.audio.speech.create(**kwargs)  # type: ignore[arg-type]
                    audio_bytes = resp.read()
                    if audio_bytes:
                        self._record_usage(
                            candidate_model, "fast", len(text), 0, extra_usd=0.0008, slot_index=idx
                        )
                        return audio_bytes
                except APIStatusError as exc:
                    if exc.status_code in (401, 403, 429):
                        break
                    continue
                except (APIConnectionError, APITimeoutError):
                    break
                except RuntimeError:
                    continue
        return None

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
                    text = getattr(transcript, "text", "") or ""
                    if text.strip():
                        self._record_usage(
                            candidate_model, "fast", 100, 20, extra_usd=0.0006, slot_index=idx
                        )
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

"""Per-user gateway adapter: atomic quota checks at the actual AI invocation boundary."""

from __future__ import annotations

import base64
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import date

from pydantic import BaseModel
from qinzi_hub.domain.auth import QuotaKind, UserQuotaPolicy
from qinzi_hub.domain.models import BudgetSummary, ModelTier
from qinzi_hub.gateway.billing import capture_usage
from qinzi_hub.gateway.image_studio import ImageRenderResult
from qinzi_hub.gateway.llm_gateway import LLMGateway
from qinzi_hub.repository.ai_usage_repo import AiUsageRepository


class QuotaGateway:
    def __init__(
        self,
        gateway: LLMGateway,
        usage: AiUsageRepository,
        policy: UserQuotaPolicy,
        user_id: str,
        *,
        default_policy: UserQuotaPolicy | None = None,
    ) -> None:
        self._gateway = gateway
        self._usage = usage
        self._default_policy = default_policy or policy
        self._user_id = user_id

    def preflight_image(self) -> None:
        from qinzi_hub.safety.quota import QuotaExceededError

        result = self._usage.check_quota(
            self._user_id,
            policy=self._usage.resolve_user_quota_policy(
                self._user_id, default_policy=self._default_policy
            ),
            kind="image",
            estimated_cost_usd=0.03,
        )
        if not result.allowed:
            raise QuotaExceededError(result)

    def _reserve(self, kind: QuotaKind, cost: float = 0.0) -> date:
        return self._usage.reserve(
            self._user_id,
            policy=self._usage.resolve_user_quota_policy(
                self._user_id, default_policy=self._default_policy
            ),
            kind=kind,
            estimated_cost_usd=cost,
        )

    @contextmanager
    def _invocation(self, kind: QuotaKind, estimate: float) -> Iterator[None]:
        day = self._reserve(kind, estimate)
        with capture_usage() as receipt:
            try:
                yield
            finally:
                self._usage.settle(
                    self._user_id,
                    kind=kind,
                    reserved_cost=estimate,
                    actual_cost=receipt.cost_usd,
                    on_date=day,
                    release_call=not receipt.billed
                    and bool(getattr(self._gateway, "usage_receipts", False)),
                )

    def complete_structured[T: BaseModel](
        self, *, tier: ModelTier, system_prompt: str, user_prompt: str, response_model: type[T]
    ) -> T | None:
        with self._invocation("llm", 0.0001):
            return self._gateway.complete_structured(
                tier=tier,
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                response_model=response_model,
            )

    def speak(
        self, text: str, *, voice: str = "marin", speed: float = 1.0, style: str = "auto"
    ) -> bytes | None:
        with self._invocation("tts", 0.0008 + len(text) * 0.00000025):
            try:
                return self._gateway.speak(text, voice=voice, speed=speed, style=style)
            except TypeError as exc:
                if "style" not in str(exc):
                    raise
                return self._gateway.speak(text, voice=voice, speed=speed)

    def transcribe(
        self, audio_bytes: bytes, *, filename: str = "speech.webm", language: str | None = None
    ) -> str | None:
        with self._invocation("stt", 0.000645):
            return self._gateway.transcribe(audio_bytes, filename=filename, language=language)

    def _render_drawing(
        self, safe_prompt: str, *, sketch_png_bytes: bytes | None = None, slot_offset: int = 0
    ) -> ImageRenderResult:
        reserved_day = self._reserve("image", 0.03)
        try:
            render = getattr(self._gateway, "render_drawing", None)
            if callable(render):
                result = render(
                    safe_prompt, sketch_png_bytes=sketch_png_bytes, slot_offset=slot_offset
                )
            else:
                url = self._gateway.generate_sticker_data_url(safe_prompt)
                content = base64.b64decode(url.split(",", 1)[1]) if url and "," in url else None
                result = ImageRenderResult(
                    image_bytes=content,
                    ext="webp" if url and "image/webp" in url else "png",
                    model_used="fallback",
                )
        except Exception:
            self._usage.refund_failed_image(
                self._user_id, estimated_cost_usd=0.03, on_date=reserved_day
            )
            raise
        if result.image_bytes is None:
            self._usage.refund_failed_image(
                self._user_id, estimated_cost_usd=0.03, on_date=reserved_day
            )
        return result

    def render_drawing(
        self, safe_prompt: str, *, sketch_png_bytes: bytes | None = None, slot_offset: int = 0
    ) -> ImageRenderResult:
        if not getattr(self._gateway, "usage_receipts", False):
            return self._render_drawing(
                safe_prompt, sketch_png_bytes=sketch_png_bytes, slot_offset=slot_offset
            )
        with self._invocation("image", 0.03003):
            return self._gateway.render_drawing(
                safe_prompt, sketch_png_bytes=sketch_png_bytes, slot_offset=slot_offset
            )

    def generate_sticker_data_url(self, safe_prompt: str) -> str | None:
        result = self.render_drawing(safe_prompt)
        if result.image_bytes is None:
            return None
        return (
            f"data:image/{result.ext};base64,{base64.b64encode(result.image_bytes).decode('ascii')}"
        )

    def get_budget_summary(self) -> BudgetSummary:
        return self._gateway.get_budget_summary()

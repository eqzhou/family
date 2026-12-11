"""Environment multi-slot OpenAI credential loader with strict secret masking."""

from __future__ import annotations

import math
import os
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path

from dotenv import dotenv_values
from qinzi_hub.domain.auth import UserQuotaPolicy
from qinzi_hub.domain.models import MaskedSlotSummary
from qinzi_hub.safety.session_auth import DEFAULT_SESSION_TTL_DAYS

DEFAULT_OPENAI_BASE_URL = "https://api.openai.com/v1"
DEFAULT_USER_DAILY_BUDGET_USD = 1.0
DEFAULT_USER_DAILY_AI_CALL_LIMIT = 60
DEFAULT_USER_DAILY_IMAGE_LIMIT = 12


@dataclass(frozen=True, slots=True)
class AuthRuntimeConfig:
    """Runtime authentication, invite, and per-user AI quota defaults loaded from environment."""

    registration_invite_code: str = ""
    session_ttl_days: int = DEFAULT_SESSION_TTL_DAYS
    user_daily_budget_usd: float = DEFAULT_USER_DAILY_BUDGET_USD
    user_daily_ai_call_limit: int = DEFAULT_USER_DAILY_AI_CALL_LIMIT
    user_daily_image_limit: int = DEFAULT_USER_DAILY_IMAGE_LIMIT
    csrf_allowed_origins: tuple[str, ...] = ()
    trusted_proxy_ips: tuple[str, ...] = ()

    def to_quota_policy(self) -> UserQuotaPolicy:
        return UserQuotaPolicy(
            daily_budget_usd=self.user_daily_budget_usd,
            daily_ai_call_limit=self.user_daily_ai_call_limit,
            daily_image_limit=self.user_daily_image_limit,
        )


@dataclass(frozen=True, slots=True)
class KeySlot:
    """Single OpenAI-compatible endpoint + key slot (never logs raw api_key)."""

    slot_label: str
    api_key: str
    base_url: str = DEFAULT_OPENAI_BASE_URL

    def __repr__(self) -> str:
        summary = self.masked_summary()
        return (
            f"KeySlot(slot={self.slot_label!r}, key={summary.masked_key!r}, url={self.base_url!r})"
        )

    def masked_summary(self, *, active: bool = False) -> MaskedSlotSummary:
        trimmed = self.api_key.strip()
        if len(trimmed) <= 8:
            masked = "***" + trimmed[-2:] if len(trimmed) >= 2 else "***"
        else:
            masked = f"{trimmed[:5]}...{trimmed[-4:]}"
        return MaskedSlotSummary(
            slot_label=self.slot_label,
            masked_key=masked,
            base_url=self.base_url,
            active=active,
        )


def _discover_default_env_path() -> Path | None:
    explicit = os.environ.get("OPENAI_ENV_PATH", "").strip()
    if explicit:
        explicit_path = Path(explicit).expanduser()
        if not explicit_path.is_file():
            raise FileNotFoundError("OPENAI_ENV_PATH does not point to a configuration file")
        return explicit_path

    cwd = Path.cwd().resolve()
    for directory in (cwd, *cwd.parents):
        candidate = directory / ".env"
        if candidate.is_file():
            return candidate
        if (directory / ".git").exists():
            break

    return None


def load_env_map(
    env_path: Path | None = None,
    *,
    include_process_env: bool = True,
) -> dict[str, str]:
    """Load key-value configuration map without printing or mutating os.environ."""
    merged: dict[str, str] = {}
    resolved = env_path if env_path is not None else _discover_default_env_path()
    if resolved is not None and resolved.is_file():
        raw_values = dotenv_values(resolved)
        for key, value in raw_values.items():
            if value is not None:
                merged[key] = value.strip()

    if include_process_env:
        for env_key in (
            "OPENAI_API_KEY",
            "OPENAI_BASE_URL",
            *(f"OPENAI_API_KEY_{i}" for i in range(1, 5)),
            *(f"OPENAI_BASE_URL_{i}" for i in range(1, 5)),
            "OPENAI_FAST_MODEL",
            "OPENAI_REASONING_MODEL",
            "OPENAI_TTS_MODEL",
            "OPENAI_STT_MODEL",
            "OPENAI_IMAGE_MODEL",
            "OPENAI_IMAGE_EDIT_MODEL",
            "DAILY_BUDGET_USD",
            "ENABLE_AI_STICKER_IMAGE",
            "FAMILY_ACCESS_CODE",
            "REGISTRATION_INVITE_CODE",
            "SESSION_TTL_DAYS",
            "USER_DAILY_BUDGET_USD",
            "USER_DAILY_AI_CALL_LIMIT",
            "USER_DAILY_IMAGE_LIMIT",
            "CSRF_ALLOWED_ORIGINS",
            "TRUSTED_PROXY_IPS",
            "APP_TIMEZONE",
            "PARENT_DEFAULT_PIN",
        ):
            proc_val = os.environ.get(env_key)
            if proc_val is not None and proc_val.strip():
                merged[env_key] = proc_val.strip()

    return merged


def load_key_slots(
    env_path: Path | None = None,
    *,
    include_process_env: bool = True,
) -> list[KeySlot]:
    """Return ordered deduplicated key slots, placing the active OPENAI_API_KEY first."""
    values = load_env_map(env_path=env_path, include_process_env=include_process_env)
    active_key = values.get("OPENAI_API_KEY", "").strip()
    active_url = values.get("OPENAI_BASE_URL", "").strip()
    default_url = active_url or DEFAULT_OPENAI_BASE_URL

    numbered_slots: list[KeySlot] = []
    matched_active_slot: KeySlot | None = None

    for idx in range(1, 5):
        slot_key = values.get(f"OPENAI_API_KEY_{idx}", "").strip()
        if not slot_key:
            continue
        slot_url = values.get(f"OPENAI_BASE_URL_{idx}", "").strip() or default_url
        slot = KeySlot(slot_label=f"slot-{idx}", api_key=slot_key, base_url=slot_url)
        if active_key and slot_key == active_key and matched_active_slot is None:
            matched_active_slot = KeySlot(
                slot_label=f"slot-{idx}",
                api_key=slot_key,
                base_url=active_url or slot_url,
            )
        else:
            numbered_slots.append(slot)

    ordered: list[KeySlot] = []
    if matched_active_slot is not None:
        ordered.append(matched_active_slot)
    elif active_key:
        ordered.append(KeySlot(slot_label="primary", api_key=active_key, base_url=default_url))

    seen_keys = {s.api_key for s in ordered}
    for slot in numbered_slots:
        if slot.api_key not in seen_keys:
            ordered.append(slot)
            seen_keys.add(slot.api_key)

    return ordered


def _parse_non_negative_float(raw: str | None, default: float) -> float:
    text = (raw or "").strip()
    if not text:
        return default
    try:
        value = float(text)
    except ValueError:
        return default
    if not math.isfinite(value) or value < 0:
        return default
    return value


def _parse_non_negative_int(
    raw: str | None,
    default: int,
    *,
    min_value: int = 0,
    max_value: int | None = None,
) -> int:
    text = (raw or "").strip()
    if not text:
        return default
    try:
        value = int(text)
    except ValueError:
        return default
    if value < min_value:
        return default
    if max_value is not None:
        return min(value, max_value)
    return value


def load_auth_runtime_config(
    env_map: Mapping[str, str] | None = None,
    *,
    env_path: Path | None = None,
    include_process_env: bool = True,
) -> AuthRuntimeConfig:
    """Load auth & per-user quota settings, falling back from REGISTRATION_INVITE_CODE to FAMILY_ACCESS_CODE."""
    values = (
        dict(env_map)
        if env_map is not None
        else load_env_map(env_path=env_path, include_process_env=include_process_env)
    )
    invite_code = (
        values.get("REGISTRATION_INVITE_CODE", "").strip()
        or values.get("FAMILY_ACCESS_CODE", "").strip()
    )
    session_ttl_days = _parse_non_negative_int(
        values.get("SESSION_TTL_DAYS"),
        DEFAULT_SESSION_TTL_DAYS,
        min_value=1,
        max_value=365,
    )
    budget_usd = _parse_non_negative_float(
        values.get("USER_DAILY_BUDGET_USD"),
        DEFAULT_USER_DAILY_BUDGET_USD,
    )
    ai_call_limit = _parse_non_negative_int(
        values.get("USER_DAILY_AI_CALL_LIMIT"),
        DEFAULT_USER_DAILY_AI_CALL_LIMIT,
    )
    image_limit = _parse_non_negative_int(
        values.get("USER_DAILY_IMAGE_LIMIT"),
        DEFAULT_USER_DAILY_IMAGE_LIMIT,
    )
    raw_origins = values.get("CSRF_ALLOWED_ORIGINS", "")
    origins = tuple(item.strip() for item in raw_origins.split(",") if item.strip())
    raw_proxies = values.get("TRUSTED_PROXY_IPS", "")
    trusted_proxies = tuple(item.strip() for item in raw_proxies.split(",") if item.strip())
    return AuthRuntimeConfig(
        registration_invite_code=invite_code,
        session_ttl_days=session_ttl_days,
        user_daily_budget_usd=budget_usd,
        user_daily_ai_call_limit=ai_call_limit,
        user_daily_image_limit=image_limit,
        csrf_allowed_origins=origins,
        trusted_proxy_ips=trusted_proxies,
    )

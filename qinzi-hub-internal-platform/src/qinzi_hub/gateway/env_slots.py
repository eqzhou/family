"""Environment multi-slot OpenAI credential loader with strict secret masking."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import dotenv_values
from qinzi_hub.domain.models import MaskedSlotSummary

DEFAULT_OPENAI_BASE_URL = "https://api.openai.com/v1"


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

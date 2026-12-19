"""Typed FastAPI request schemas for core learning hub endpoints."""

from __future__ import annotations

import re
from datetime import date
from typing import Annotated, Literal

from early_learning.curriculum.catalog import EnglishStage, MathStage
from early_learning.orchestrator.models import TrainingTrack
from pydantic import BaseModel, Field, StringConstraints, field_validator
from qinzi_hub.domain.models import AgeInteractionMode
from qinzi_hub.gateway.tts_styles import ALLOWED_TTS_VOICES
from qinzi_hub.time_utils import app_today

_ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
ALLOWED_CHILD_GENDERS = frozenset({"", "girl", "boy", "other"})
ALLOWED_STUDIO_IDS = frozenset(
    {
        "math", "math_lab", "spatial_time", "toddler_play", "toddler_english",
        "phonics_lab", "forest_theater", "english", "vocab_wall", "storybook",
        "bedtime_nest", "drawing_book", "growth_album", "family_moments", "weekend_outing",
    }
)


def _validate_birth_date(value: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        return ""
    if not _ISO_DATE_RE.fullmatch(cleaned):
        raise ValueError("出生日期格式需为 YYYY-MM-DD")
    parsed = date.fromisoformat(cleaned)
    if parsed > app_today():
        raise ValueError("出生日期不能晚于今天")
    if parsed.year < 2005:
        raise ValueError("出生日期超出有效范围")
    return parsed.isoformat()


def _validate_hidden_studios(value: list[str]) -> list[str]:
    cleaned: list[str] = []
    for raw in value:
        sid = raw.strip()
        if sid not in ALLOWED_STUDIO_IDS:
            raise ValueError(f"未知工坊标识：{sid}")
        if sid not in cleaned:
            cleaned.append(sid)
    return cleaned

__all__ = [
    "ALLOWED_TTS_VOICES",
    "MAX_STT_UPLOAD_BYTES",
    "HeartbeatReq",
    "LoginReq",
    "MagicCanvasReq",
    "StartSessionReq",
    "SubmitStepReq",
    "TTSReq",
    "UnlockReq",
    "UpdateProfileReq",
]

MAX_STT_UPLOAD_BYTES = 10 * 1024 * 1024


class LoginReq(BaseModel):
    username: str = Field(max_length=128)
    password: str = Field(max_length=128)


class RegisterReq(LoginReq):
    display_name: str = Field(default="", max_length=40)
    invite_code: str = Field(default="", max_length=128)


class CreateInviteReq(BaseModel):
    code: str = Field(default="", max_length=32)
    note: str = Field(default="", max_length=100)
    max_uses: int = Field(default=1, ge=1, le=100)
    expires_in_days: int | None = Field(default=None, ge=1, le=365)


Interest = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=20)]
ChildName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=20)]


class CreateChildReq(BaseModel):
    display_name: ChildName
    age_years: float = Field(ge=1, le=15)
    mode: AgeInteractionMode
    avatar_emoji: str = Field(default="🌟", min_length=1, max_length=8)
    interests: list[Interest] = Field(default_factory=list, max_length=12)
    math_stage: MathStage = "M0"
    english_stage: EnglishStage = "E0"
    daily_limit_seconds: int = Field(default=0, ge=0, le=3600)
    birth_date: str = Field(default="", max_length=16)
    gender: Literal["", "girl", "boy", "other"] = ""
    hidden_studios: list[str] = Field(default_factory=list, max_length=15)
    bedtime_hour: int = Field(default=21, ge=18, le=23)

    @field_validator("birth_date")
    @classmethod
    def check_birth_date(cls, value: str) -> str:
        return _validate_birth_date(value)

    @field_validator("hidden_studios")
    @classmethod
    def check_hidden_studios(cls, value: list[str]) -> list[str]:
        return _validate_hidden_studios(value)


class StartSessionReq(BaseModel):
    child_id: str = Field(min_length=1, max_length=64)
    track: TrainingTrack = "mixed"
    resume: bool = True
    scene: str = Field(default="all", max_length=24)


class SwapDirectorCardReq(BaseModel):
    scene: str = Field(default="all", max_length=24)
    exclude_titles: list[str] = Field(default_factory=list, max_length=24)


class SubmitStepReq(BaseModel):
    step_id: str = Field(min_length=1, max_length=64)
    answer: str = Field(max_length=200)
    attempt_number: int = Field(default=1, ge=1, le=100)


class HeartbeatReq(BaseModel):
    child_id: str = Field(min_length=1, max_length=64)
    delta_seconds: int = Field(default=15, ge=1, le=1800)


class UnlockReq(BaseModel):
    child_id: str = Field(min_length=1, max_length=64)
    pin: str = Field(max_length=32)
    bonus_seconds: int = Field(default=300, ge=60, le=1800)


class UpdateProfileReq(BaseModel):
    display_name: ChildName | None = None
    age_years: float | None = Field(default=None, ge=1, le=15)
    avatar_emoji: str | None = Field(default=None, min_length=1, max_length=8)
    mode: AgeInteractionMode | None = None
    interests: list[Interest] | None = Field(default=None, max_length=12)
    daily_limit_seconds: int | None = Field(default=None, ge=0, le=3600)
    math_stage: MathStage | None = None
    english_stage: EnglishStage | None = None
    birth_date: str | None = Field(default=None, max_length=16)
    gender: Literal["", "girl", "boy", "other"] | None = None
    hidden_studios: list[str] | None = Field(default=None, max_length=15)
    bedtime_hour: int | None = Field(default=None, ge=18, le=23)
    parent_pin: str = Field(default="", max_length=16)

    @field_validator(
        "display_name",
        "age_years",
        "avatar_emoji",
        "mode",
        "interests",
        "daily_limit_seconds",
        "math_stage",
        "english_stage",
        "birth_date",
        "gender",
        "hidden_studios",
        "bedtime_hour",
        mode="before",
    )
    @classmethod
    def reject_null(cls, value: object) -> object:
        if value is None:
            raise ValueError("档案字段不能为 null")
        return value

    @field_validator("birth_date")
    @classmethod
    def check_birth_date(cls, value: str | None) -> str | None:
        return None if value is None else _validate_birth_date(value)

    @field_validator("hidden_studios")
    @classmethod
    def check_hidden_studios(cls, value: list[str] | None) -> list[str] | None:
        return None if value is None else _validate_hidden_studios(value)


MAX_SKETCH_DATA_URL_CHARS = 7_000_000
DrawingStyleKey = Literal["watercolor", "clay", "sticker", "guofeng", "crayon"]


class MagicCanvasReq(BaseModel):
    child_id: str = Field(min_length=1, max_length=64)
    number_word: str = Field(default="two", max_length=24)
    color_word: str = Field(default="yellow", max_length=24)
    noun_word: str = Field(default="duck", max_length=32)
    prep_phrase: str = Field(default="", max_length=80)
    custom_idea: str = Field(default="", max_length=200)
    sketch_data_url: str = Field(default="", max_length=MAX_SKETCH_DATA_URL_CHARS)
    style: DrawingStyleKey = "watercolor"

    @field_validator("sketch_data_url")
    @classmethod
    def validate_sketch_prefix(cls, value: str) -> str:
        if value and not value.lower().startswith("data:image/png;base64,"):
            raise ValueError("手绘底稿仅支持 PNG Base64 数据格式")
        return value


class SaveSketchReq(BaseModel):
    child_id: str = Field(min_length=1, max_length=64)
    sketch_data_url: str = Field(min_length=1, max_length=MAX_SKETCH_DATA_URL_CHARS)
    caption: str = Field(default="", max_length=160)
    client_request_id: str = Field(default="", max_length=48)

    @field_validator("sketch_data_url")
    @classmethod
    def validate_png_prefix(cls, value: str) -> str:
        if not value.lower().startswith("data:image/png;base64,"):
            raise ValueError("手绘图片仅支持 PNG Base64 数据格式")
        return value


class ColoringLineartReq(BaseModel):
    child_id: str = Field(min_length=1, max_length=64)
    idea: str = Field(min_length=1, max_length=160)


class RestyleStickerReq(BaseModel):
    style: DrawingStyleKey = "watercolor"


class UpdateStickerAudioReq(BaseModel):
    media_id: str | None = Field(default=None, max_length=64)


class TTSReq(BaseModel):
    text: str = Field(max_length=1200)
    voice: str = Field(default="marin", max_length=32)
    speed: float = Field(default=1.0, ge=0.5, le=1.5)
    style: str = Field(default="auto", max_length=32)


class ChildHeartbeatReq(BaseModel):
    delta_seconds: int = Field(default=15, ge=1, le=300)
    source: str = Field(default="general", max_length=32)


class FillMissingReq(BaseModel):
    wait_for_images: bool = False


class RepaintReq(BaseModel):
    instruction: str = Field(default="", max_length=300)


class CompletePrintableReq(BaseModel):
    seed: int = Field(default=0, ge=0, le=2_147_483_647)
    worksheet_date: str = Field(default="", max_length=16)
    skill_ids: list[str] = Field(default_factory=list, max_length=12)

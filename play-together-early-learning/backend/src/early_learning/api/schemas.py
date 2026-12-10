"""Typed FastAPI request schemas for core learning hub endpoints."""

from __future__ import annotations

from typing import Annotated

from early_learning.curriculum.catalog import EnglishStage, MathStage
from early_learning.orchestrator.models import TrainingTrack
from pydantic import BaseModel, Field, StringConstraints, field_validator
from qinzi_hub.domain.models import AgeInteractionMode
from qinzi_hub.gateway.tts_styles import ALLOWED_TTS_VOICES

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


class StartSessionReq(BaseModel):
    child_id: str
    track: TrainingTrack = "mixed"


class SubmitStepReq(BaseModel):
    step_id: str
    answer: str
    attempt_number: int = Field(default=1, ge=1)


class HeartbeatReq(BaseModel):
    child_id: str
    delta_seconds: int = Field(default=15, ge=1, le=1800)


class UnlockReq(BaseModel):
    child_id: str
    pin: str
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

    @field_validator(
        "display_name",
        "age_years",
        "avatar_emoji",
        "mode",
        "interests",
        "daily_limit_seconds",
        "math_stage",
        "english_stage",
        mode="before",
    )
    @classmethod
    def reject_null(cls, value: object) -> object:
        if value is None:
            raise ValueError("档案字段不能为 null")
        return value


class MagicCanvasReq(BaseModel):
    child_id: str
    number_word: str = "two"
    color_word: str = "yellow"
    noun_word: str = "duck"
    prep_phrase: str = ""
    custom_idea: str = ""
    sketch_data_url: str = ""


class TTSReq(BaseModel):
    text: str = Field(max_length=1200)
    voice: str = "marin"
    speed: float = Field(default=1.0, ge=0.5, le=1.5)
    style: str = Field(default="auto", max_length=32)


class ChildHeartbeatReq(BaseModel):
    delta_seconds: int = Field(default=15, ge=1, le=300)
    source: str = Field(default="general", max_length=32)


class FillMissingReq(BaseModel):
    wait_for_images: bool = False


class RepaintReq(BaseModel):
    instruction: str = Field(default="", max_length=300)

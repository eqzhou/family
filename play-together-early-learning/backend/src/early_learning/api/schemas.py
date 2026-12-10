"""Typed FastAPI request schemas for core learning hub endpoints."""

from __future__ import annotations

from early_learning.curriculum.catalog import EnglishStage, MathStage
from early_learning.orchestrator.models import TrainingTrack
from pydantic import BaseModel, Field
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
    passcode: str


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
    display_name: str | None = None
    mode: AgeInteractionMode | None = None
    interests: list[str] | None = None
    daily_limit_seconds: int | None = Field(default=None, ge=0, le=3600)
    math_stage: MathStage | None = None
    english_stage: EnglishStage | None = None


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

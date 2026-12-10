"""Expressive OpenAI gpt-4o-mini-tts voice allowlist and directorial style instructions."""

from __future__ import annotations

import re

ALLOWED_TTS_VOICES: frozenset[str] = frozenset(
    {
        "alloy",
        "ash",
        "ballad",
        "cedar",
        "coral",
        "echo",
        "fable",
        "marin",
        "nova",
        "onyx",
        "sage",
        "shimmer",
        "verse",
    }
)

TTS_STYLE_INSTRUCTIONS: dict[str, str] = {
    "cheerful_tutor": (
        "Speak like a warm, encouraging children's picture-book storyteller talking to a 5-year-old. "
        "Keep a gentle smile in your voice, use clear natural pronunciation, expressive melodic "
        "intonation, and natural unhurried phrasing—never flat, stiff, or robotic."
    ),
    "story_zh": (
        "用温暖亲切、像专业儿童有声绘本主播一样的自然口吻朗读中文，语调生动有画面感、"
        "轻重缓急自然、带着温柔的微笑，绝不生硬念稿或机械断句。"
    ),
    "theater_warm": (
        "Act as a lovable, warm-hearted animated storybook friend performing on a cozy puppet stage "
        "for a young child. Express genuine delight, warm smiles, and lively theatrical intonation "
        "with clear, unhurried English articulation—sound like a Pixar voice actor, never robotic."
    ),
    "theater_lively": (
        "Act as a bright, playful, energetic cartoon animal character on a joyful forest puppet stage "
        "for a 5-year-old child. Use sparkling cheerful energy, bouncy melodic phrasing, and warm "
        "crystal-clear English—sound expressive and alive, never flat."
    ),
    "theater_bedtime": (
        "Act as a gentle, soothing bedtime fairy-tale character speaking softly to a sleepy young child. "
        "Use a tender, comforting, warmly smiling tone with unhurried peaceful cadence and soft warmth."
    ),
    "kid_cheerful": (
        "Speak with bright, curious, joyful childlike enthusiasm as a young hero joining a forest "
        "puppet play. Sound lively, natural, warm, and clear."
    ),
    "phonics_clear": (
        "Speak as a warm early-reading phonics teacher for a 6-year-old. Pronounce each phoneme and "
        "word clearly with friendly enthusiasm, natural smile, and crisp articulation."
    ),
}

_CJK_RE = re.compile(r"[\u4e00-\u9fff]")


def resolve_tts_instructions(text: str, style: str = "auto") -> str:
    """Select expressive directorial instructions tailored to style and detected language."""
    clean_style = style.strip().lower()
    if clean_style in TTS_STYLE_INSTRUCTIONS:
        return TTS_STYLE_INSTRUCTIONS[clean_style]
    if _CJK_RE.search(text):
        return TTS_STYLE_INSTRUCTIONS["story_zh"]
    return TTS_STYLE_INSTRUCTIONS["cheerful_tutor"]

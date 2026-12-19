"""Pure child-safety, anti-spoiler, and eye-care time-gate guardrails."""

from __future__ import annotations

import re

from qinzi_hub.domain.models import TimeGateState

_UNSAFE_CHILD_PATTERNS = (
    "笨蛋",
    "太笨",
    "真傻",
    "恐怖",
    "流血",
    "怪物吃掉",
    "stupid",
    "idiot",
    "scary monster",
    "blood",
    "weapon",
)


def _contains_token_with_boundary(text: str, token: str) -> bool:
    cleaned = token.strip()
    if not cleaned:
        return False
    if cleaned.isdigit():
        pattern = rf"(?<!\d){re.escape(cleaned)}(?!\d)"
        return re.search(pattern, text) is not None
    if cleaned.isascii() and cleaned.replace(" ", "").isalpha():
        pattern = rf"(?<![A-Za-z]){re.escape(cleaned)}(?![A-Za-z])"
        return re.search(pattern, text, flags=re.IGNORECASE) is not None
    return cleaned in text


def sanitize_tutor_hint(
    hint_text: str,
    forbidden_tokens: set[str],
    attempt_number: int,
    fallback_hint: str,
) -> str:
    """Block answer spoilers on early attempts and remove discouraging/unsafe phrases."""
    candidate = hint_text.strip()
    if not candidate:
        return fallback_hint

    lowered = candidate.lower()
    if any(bad in lowered for bad in _UNSAFE_CHILD_PATTERNS):
        return fallback_hint

    if attempt_number < 3:
        for token in forbidden_tokens:
            if _contains_token_with_boundary(candidate, token):
                return fallback_hint

    return candidate


def evaluate_time_gate(
    elapsed_seconds: int,
    limit_seconds: int = 0,
    bonus_seconds: int = 0,
) -> TimeGateState:
    """Compute time-gate state; limit_seconds <= 0 disables lockout completely."""
    safe_elapsed = max(0, elapsed_seconds)
    if limit_seconds <= 0:
        return TimeGateState(
            locked=False,
            elapsed_seconds=safe_elapsed,
            effective_limit_seconds=0,
            remaining_seconds=0,
            message="自由探索模式（不限时）",
        )

    effective_limit = max(60, limit_seconds + max(0, bonus_seconds))
    remaining = max(0, effective_limit - safe_elapsed)
    locked = safe_elapsed >= effective_limit
    wind_down = not locked and 0 < remaining <= 120

    if locked:
        effective_minutes = max(1, (effective_limit + 59) // 60)
        message = f"小眼睛已经探险 {effective_minutes} 分钟啦！跟小熊一起闭眼休息、看看远处的绿树吧～"
    elif wind_down:
        minutes_left = max(1, (remaining + 59) // 60)
        message = f"今日探险剩余约 {minutes_left} 分钟，把手上这一小关收好尾就准备护眼休息啰～"
    else:
        minutes_left = max(1, (remaining + 59) // 60)
        message = f"今日探险剩余约 {minutes_left} 分钟"

    return TimeGateState(
        locked=locked,
        elapsed_seconds=safe_elapsed,
        effective_limit_seconds=effective_limit,
        remaining_seconds=remaining,
        message=message,
    )


DRAWING_STYLE_PROMPTS: dict[str, str] = {
    "watercolor": (
        "hand-painted watercolor and soft gouache with delicate colored-pencil linework "
        "on textured cream cotton paper, warm golden-hour lighting, Beatrix Potter and Ghibli inspired"
    ),
    "clay": (
        "adorable handcrafted polymer clay miniature diorama, soft matte rounded clay textures, "
        "warm studio tabletop lighting, subtle depth of field, cozy stop-motion storybook look"
    ),
    "sticker": (
        "charming 3D puffy vinyl die-cut sticker art with crisp cream border, glossy soft highlights, "
        "vibrant pastel storybook colors, cute kawaii rounded proportions on a dreamy soft backdrop"
    ),
    "guofeng": (
        "traditional Chinese mineral-pigment watercolor (qinglv shanshui) picture-book illustration, "
        "delicate ink outlines on warm rice paper, emerald blue-green hills, auspicious soft clouds"
    ),
    "crayon": (
        "warm nostalgic oil-pastel and wax-crayon children's journal sketch on slightly grainy sketchbook "
        "paper, playful visible crayon hatching, joyful hand-made colors and soft sunlit atmosphere"
    ),
}


def resolve_drawing_style_prompt(style: str) -> str:
    """Return a child-safe English art-direction clause for a known drawing style."""
    return DRAWING_STYLE_PROMPTS.get(style.strip().lower(), DRAWING_STYLE_PROMPTS["watercolor"])


def _clean_art_phrase(parts: tuple[str, ...], default_phrase: str) -> str:
    safe_parts = [
        re.sub(r"[^a-zA-Z0-9\s,.'-]", "", part).strip().lower()
        for part in parts
        if part.strip()
    ]
    core_phrase = " ".join(safe_parts) or default_phrase
    for bad in _UNSAFE_CHILD_PATTERNS:
        core_phrase = re.sub(rf"\b{re.escape(bad)}\b", "happy", core_phrase)
    return core_phrase


def sanitize_magic_canvas_prompt(
    number_word: str,
    color_word: str,
    noun_word: str,
    prep_phrase: str = "",
    *,
    has_child_sketch: bool = False,
    style: str = "watercolor",
) -> str:
    """Build a child-safe picture-book prompt supporting 5 curated illustration styles."""
    core_phrase = _clean_art_phrase(
        (number_word, color_word, noun_word, prep_phrase),
        "two fluffy yellow ducklings by a sunny pond",
    )
    style_desc = resolve_drawing_style_prompt(style)
    if has_child_sketch:
        return (
            f"Transform this child's hand-drawn doodle into an enchanting award-winning children's "
            f"picture book illustration depicting: {core_phrase}. Faithfully preserve the child's "
            f"original composition, character placement, poses, and chosen colors. Art style: {style_desc}. "
            "Wholesome and joyful, rich storybook background details, strictly no text, letters, or watermarks."
        )
    return (
        f"Award-winning children's picture book full-bleed illustration of {core_phrase}. "
        f"Art style: {style_desc}. Expressive adorable characters, lush storybook scenery, "
        "wholesome joyful atmosphere, strictly no text, letters, or watermarks."
    )


def sanitize_coloring_lineart_prompt(idea_en: str) -> str:
    """Build a crisp black-and-white printable coloring-book outline prompt."""
    core_phrase = _clean_art_phrase((idea_en,), "a smiling cute baby dinosaur in a sunny garden")
    return (
        f"Simple children's coloring book page line art illustration of {core_phrase}. "
        "Pure solid white background, bold crisp uniform black ink outlines ONLY, completely enclosed "
        "large open shapes easy for a 4-year-old to color inside, minimal uncluttered cute details, "
        "STRICTLY NO color, NO shading, NO gray tones, NO hatching, NO gradients, NO text, NO letters, NO border frame."
    )

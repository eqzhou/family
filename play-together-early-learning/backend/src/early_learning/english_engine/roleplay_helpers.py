"""Pure-English sanitization, stage-adaptive sizing, vocab extraction & prop helpers."""

from __future__ import annotations

import re

from early_learning.curriculum.catalog import VOCAB_BY_ID
from early_learning.english_engine.roleplay_catalog import RoleplayScenario, TheaterAct
from qinzi_hub.safety.guardrails import sanitize_tutor_hint

_CJK_OR_FULLWIDTH_RE = re.compile(r"[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]+")
_WORD_TOKEN_RE = re.compile(r"[a-z]+")

KEYWORD_PROP_ICONS: tuple[tuple[str, str], ...] = (
    ("strawberry", "strawberry"), ("strawberries", "strawberry"), ("watermelon", "watermelon"),
    ("umbrella", "umbrella"), ("octopus", "octopus"), ("banana", "banana"),
    ("rabbit", "rabbit"), ("crown", "trophy_crown"), ("story", "studio_storybook"),
    ("apple", "apple"), ("igloo", "igloo"), ("queen", "queen"), ("zebra", "zebra"),
    ("green", "color_green"), ("purple", "color_purple"), ("yellow", "color_yellow"),
    ("blue", "color_blue"), ("pink", "color_pink"), ("milk", "milk"), ("kite", "kite"),
    ("frog", "frog"), ("fish", "fish"), ("lion", "lion"), ("bird", "bird"),
    ("bear", "bear"), ("duck", "duck"), ("star", "star"), ("jump", "jump"),
    ("clap", "clap"), ("spin", "spin"), ("stop", "stop"), ("egg", "egg"),
    ("cup", "cup"), ("box", "box"), ("hat", "hat"), ("car", "car"), ("bus", "bus"),
    ("van", "van"), ("cat", "cat"), ("dog", "dog"), ("fox", "fox"), ("sun", "sun"),
    ("red", "color_red"), ("run", "run"), ("sleep", "sleep"), ("hands", "hands"),
)

_PLURAL_MAP: dict[str, str] = {
    "strawberries": "strawberry",
    "apples": "apple",
    "bananas": "banana",
    "cats": "cat",
    "dogs": "dog",
    "ducks": "duck",
    "frogs": "frog",
    "bears": "bear",
    "rabbits": "rabbit",
    "stars": "star",
    "friends": "hands",
    "cups": "cup",
    "hats": "hat",
    "boxes": "box",
    "cars": "car",
    "eggs": "egg",
}


def safe_english_address(child_name: str) -> str:
    """Return an ASCII nickname so Chinese names never leak into English lines."""
    ascii_only = re.sub(r"[^A-Za-z ]+", "", child_name).strip()
    return ascii_only if len(ascii_only) >= 2 else "little friend"


def ensure_pure_english(text: str, fallback: str) -> str:
    """Strip any stray Chinese characters from English theater dialogue."""
    cleaned = sanitize_tutor_hint(text, set(), 3, fallback)
    if _CJK_OR_FULLWIDTH_RE.search(cleaned):
        stripped = _CJK_OR_FULLWIDTH_RE.sub("", cleaned)
        stripped = re.sub(r"\s*,\s*([.!?])", r"\1", stripped)
        stripped = re.sub(r"\s+([,.!?])", r"\1", stripped)
        stripped = re.sub(r",\s*,+", ",", stripped)
        stripped = re.sub(r"\s{2,}", " ", stripped).strip(" ,")
        if len(re.findall(r"[A-Za-z]+", stripped)) < 2:
            return fallback
        if stripped and stripped[-1] not in ".!?":
            stripped += "!"
        return stripped
    return cleaned


def infer_prop_icon(scenario: RoleplayScenario, act: TheaterAct, utterance: str) -> str:
    """Resolve the best watercolor prop icon for the child's chosen line."""
    low = utterance.lower()
    for qr in act.quick_replies:
        id_tok = qr.id.replace("_", " ").strip()
        if qr.label_en.lower() == low.strip() or (
            id_tok and re.search(rf"\b{re.escape(id_tok)}\b", low)
        ):
            return qr.prop_icon or qr.icon_key
    for other_act in scenario.acts:
        for qr in other_act.quick_replies:
            if qr.label_en.lower() == low.strip():
                return qr.prop_icon or qr.icon_key
    for word, icon in KEYWORD_PROP_ICONS:
        if re.search(rf"\b{re.escape(word)}\b", low):
            return icon
    return act.quick_replies[0].prop_icon or act.quick_replies[0].icon_key


def extract_matched_vocab_ids(utterance: str) -> list[str]:
    """Return unique CORE_VOCAB word IDs recognized in a child's theater turn."""
    tokens = _WORD_TOKEN_RE.findall(utterance.lower())
    matched: list[str] = []
    for tok in tokens:
        cand = tok if tok in VOCAB_BY_ID else _PLURAL_MAP.get(tok, "")
        if cand and cand in VOCAB_BY_ID and cand not in matched:
            matched.append(cand)
    return matched[:6]


def stage_sentence_bounds(english_stage: str, age_years: float) -> tuple[int, int, str]:
    """Scale target sentence length by English stage (E0 / E1-E2 / E3)."""
    st = english_stage.upper().strip()
    if st == "E0" or (st == "" and age_years < 4):
        return 2, 4, "ultra-short 2-4 words (toddler E0)"
    if st == "E3":
        return 6, 10, "expressive 6-10 words (advanced E3)"
    return 4, 7, "simple 4-7 words (beginner E1/E2)"


def extract_choice_anchor(prior_choices: list[str] | None) -> str:
    """Pull a concise English noun phrase from prior act choices for natural callbacks."""
    if not prior_choices:
        return ""
    raw = prior_choices[-1].strip().rstrip(".!?")
    raw = re.sub(r",?\s*please$", "", raw, flags=re.IGNORECASE)
    for _ in range(4):
        prev = raw
        raw = re.sub(
            r"^(i see|i like|let's|lets|here is|bring|have|go to|go|come with|look for|a|an|the|two|my|some)\s+",
            "",
            raw,
            flags=re.IGNORECASE,
        )
        if raw == prev:
            break
    raw = re.sub(r"[^A-Za-z ]+", "", raw).strip()
    words = raw.split()[:3]
    while words and words[-1].lower() in {
        "to", "the", "a", "an", "with", "for", "of", "in", "on", "me", "come",
    }:
        words.pop()
    return " ".join(words).lower()

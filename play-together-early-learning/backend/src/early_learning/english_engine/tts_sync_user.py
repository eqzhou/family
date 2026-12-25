"""Extract per-user storybook, bedtime intro/outro, and sticker TTS clips."""

from __future__ import annotations

import json
import re
import sqlite3
from collections.abc import Callable, Collection, Sequence
from pathlib import Path
from typing import Any

_SIMPLE_WORD_TRIM_RE = re.compile(r"^[^a-zA-Z]+|[^a-zA-Z]+$")


def collect_user_storybook_and_sticker_clips(
    db_path: Path,
    *,
    make_clip: Callable[..., Any],
    user_ids: Collection[str] | None = None,
    speeds: Sequence[float] = (1.0, 0.8),
) -> list[Any]:
    """Enumerate user-isolated clips for storybooks (including prompts/reviews/bedtime) and stickers."""
    if not db_path.is_file():
        return []
    planned: list[Any] = []
    conn = sqlite3.connect(f"{db_path.resolve().as_uri()}?mode=ro", uri=True, timeout=15.0)
    try:
        cur = conn.cursor()
        tables = {
            row[0] for row in cur.execute("SELECT name FROM sqlite_master WHERE type='table'")
        }
        child_names: dict[tuple[str, str], str] = {}
        if "children" in tables:
            for uid, cid, name in cur.execute("SELECT user_id, id, display_name FROM children"):
                child_names[(str(uid or "").strip(), str(cid or "").strip())] = str(name or "").strip()

        if "storybooks" in tables:
            for uid, payload_json in cur.execute("SELECT user_id, payload_json FROM storybooks"):
                user_id = str(uid or "").strip()
                if not user_id or (user_ids is not None and user_id not in user_ids):
                    continue
                book = json.loads(payload_json)
                _append_book_clips(planned, make_clip, user_id, book, child_names, speeds)

        if "stickers" in tables:
            for uid, phrase in cur.execute("SELECT user_id, english_phrase FROM stickers"):
                user_id = str(uid or "").strip()
                if not user_id or (user_ids is not None and user_id not in user_ids):
                    continue
                item = make_clip(
                    scope="user",
                    user_id=user_id,
                    engine="openai",
                    text=str(phrase or ""),
                    voice="marin",
                    style="auto",
                    speed=1.0,
                    source_tag="sticker_en",
                )
                if item is not None:
                    planned.append(item)
    finally:
        conn.close()
    return planned


def _append_book_clips(
    planned: list[Any],
    make_clip: Callable[..., Any],
    user_id: str,
    book: dict[str, Any],
    child_names: dict[tuple[str, str], str],
    speeds: Sequence[float],
) -> None:
    def _add_zh(text: str, *, speed: float, source_tag: str) -> None:
        item = make_clip(
            scope="user",
            user_id=user_id,
            engine="local_zh",
            text=text,
            voice="marin",
            style="story_zh",
            speed=speed,
            source_tag=source_tag,
        )
        if item is not None:
            planned.append(item)

    for page in book.get("pages", []):
        en_text = str(page.get("english_text") or "").strip()
        zh_text = str(page.get("chinese_caption") or "").strip()
        prompt_zh = str(page.get("parent_prompt_zh") or "").strip()
        for speed in speeds:
            if en_text:
                item = make_clip(
                    scope="user",
                    user_id=user_id,
                    engine="openai",
                    text=en_text,
                    voice="marin",
                    style="story_en",
                    speed=speed,
                    source_tag="storybook_en",
                )
                if item is not None:
                    planned.append(item)
                for tok in en_text.split():
                    word = _SIMPLE_WORD_TRIM_RE.sub("", tok) or tok
                    w_item = make_clip(
                        scope="user",
                        user_id=user_id,
                        engine="openai",
                        text=word,
                        voice="marin",
                        style="auto",
                        speed=speed,
                        source_tag="storybook_word",
                    )
                    if w_item is not None:
                        planned.append(w_item)
            if zh_text:
                _add_zh(zh_text, speed=speed, source_tag="storybook_zh")
        if prompt_zh:
            _add_zh(prompt_zh, speed=1.0, source_tag="storybook_prompt_zh")
        if en_text and 0.8 in speeds:
            bedtime_item = make_clip(
                scope="user",
                user_id=user_id,
                engine="openai",
                text=en_text,
                voice="marin",
                style="theater_bedtime",
                speed=0.8,
                source_tag="storybook_bedtime_en",
            )
            if bedtime_item is not None:
                planned.append(bedtime_item)

    for q in book.get("review_questions", []) or []:
        q_text = str(q or "").strip()
        if q_text:
            _add_zh(q_text, speed=1.0, source_tag="storybook_review_zh")

    theme = str(book.get("theme") or "").strip()
    title_zh = str(book.get("title_zh") or "").strip()
    if theme.startswith("bedtime") and title_zh and 0.8 in speeds:
        child_id = str(book.get("child_id") or "").strip()
        child_name = child_names.get((user_id, child_id), "宝贝") or "宝贝"
        intro = f"调暗灯光，盖好小被子，今晚我们来听《{title_zh}》。"
        outro = f"《{title_zh}》讲完啦，{child_name}晚安，做个甜甜的梦。"
        _add_zh(intro, speed=0.8, source_tag="bedtime_intro_zh")
        _add_zh(outro, speed=0.8, source_tag="bedtime_outro_zh")

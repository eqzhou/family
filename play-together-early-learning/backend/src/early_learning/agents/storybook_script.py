"""Pure story-first storyboard schemas and offline dynamic page-splitting fallback."""

from __future__ import annotations

import re

from pydantic import BaseModel, Field


class ScriptPage(BaseModel):
    english_text: str
    chinese_caption: str
    highlight_words: list[str] = Field(min_length=1, max_length=3)
    scene_illustration_en: str


class StoryScriptSchema(BaseModel):
    title_en: str
    title_zh: str
    full_story_outline_zh: str
    split_reason_zh: str
    character_bible_en: str
    pages: list[ScriptPage] = Field(min_length=3, max_length=10)


def build_fallback_dynamic_script(
    protagonist: str, setting: str, theme: str, custom_idea: str = ""
) -> StoryScriptSchema:
    """Dynamically split a custom story or theme arc into 4-10 natural storyboard pages."""
    sentences = [s.strip() for s in re.split(r"[。！？!?.\n]+", custom_idea) if len(s.strip()) >= 4]
    if len(sentences) >= 3:
        capped = sentences[:10]
        pages = [
            ScriptPage(
                english_text=f"Scene {i + 1}: {protagonist.capitalize()} {setting}.",
                chinese_caption=sent,
                highlight_words=["look", "happy"],
                scene_illustration_en=f"{protagonist} {setting}, scene {i + 1}: {sent}",
            )
            for i, sent in enumerate(capped)
        ]
        return StoryScriptSchema(
            title_en=f"{protagonist.title()} Story",
            title_zh=f"{protagonist}的故事",
            full_story_outline_zh=custom_idea,
            split_reason_zh=f"根据输入故事的 {len(pages)} 个情节段落自动拆分为 {len(pages)} 页画面",
            character_bible_en=f"adorable {protagonist} wearing a tiny red scarf",
            pages=pages,
        )

    is_bedtime = "晚安" in theme or "哄睡" in theme
    raw_beats = [
        (
            f"One bright morning, {protagonist} wakes up {setting}.",
            f"清晨阳光暖洋洋，{protagonist}醒来准备出发啦。",
            ["morning", "bright"],
            f"wide morning view {setting}, waking up happily",
        ),
        (
            "Look! A mysterious little trail leads behind the green bushes.",
            "看呀！绿草丛后面出现了一串神秘的小脚印。",
            ["look", "green"],
            f"curiously inspecting tiny footprints near bushes {setting}",
        ),
        (
            "Oh no, a splashing little stream blocks the way!",
            "哎呀，一条哗啦啦的小溪挡住了去路，该怎么办呢？",
            ["little", "stream"],
            f"standing by a narrow sparkling stream looking thoughtful {setting}",
        ),
        (
            "Working together, they place a mossy wooden plank across the water.",
            f"大家一起动脑筋，围绕“{theme}”齐心协力搭起了一座小木桥！",
            ["together", "water"],
            f"teaming up happily to place a small wooden bridge over the stream {setting}",
        ),
        (
            "Hooray! Across the bridge shines a basket of sweet red berries!",
            "太棒啦！小桥对面藏着满满一篮香甜的红果子！",
            ["sweet", "red"],
            f"celebrating beside a woven basket of red berries {setting}",
        ),
        (
            "Under the golden sunset, everyone shares and smiles. Goodnight!",
            "金色晚霞下，好朋友们一起分享美味，带着微笑道晚安。",
            ["shares", "smiles"],
            f"sitting together sharing berries under warm golden sunset {setting}",
        ),
    ]
    selected = raw_beats[:4] if is_bedtime else raw_beats
    return StoryScriptSchema(
        title_en=f"The {protagonist.title()} Tale",
        title_zh=f"{protagonist}的{theme}之旅",
        full_story_outline_zh="完整起承转合绘本故事",
        split_reason_zh=f"按故事的 {len(selected)} 个自然画面转场拆分为 {len(selected)} 页",
        character_bible_en=f"adorable {protagonist} wearing a tiny red polka-dot scarf",
        pages=[
            ScriptPage(
                english_text=en,
                chinese_caption=zh,
                highlight_words=hw,
                scene_illustration_en=sc,
            )
            for en, zh, hw, sc in selected
        ],
    )

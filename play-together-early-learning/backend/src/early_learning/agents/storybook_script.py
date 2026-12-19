"""Pure story-first storyboard schemas, prompt builder, richness checks, and offline fallback."""

from __future__ import annotations

import re

from early_learning.agents import nuwa_retelling
from pydantic import BaseModel, Field
from qinzi_hub.safety.guardrails import DRAWING_STYLE_PROMPTS

DEFAULT_ART_STYLE_EN = (
    "hand-painted watercolor and soft gouache with delicate colored-pencil outlines "
    "on warm cream cotton paper, gentle golden storybook lighting"
)


def resolve_storybook_art_style(art_style_key: str) -> str:
    """Resolve one of the 5 curated art style keys to an English illustration clause."""
    return DRAWING_STYLE_PROMPTS.get(art_style_key.strip().lower(), DEFAULT_ART_STYLE_EN)


class ScriptPage(BaseModel):
    english_text: str
    chinese_caption: str
    highlight_words: list[str] = Field(min_length=1, max_length=3)
    scene_illustration_en: str
    parent_prompt_zh: str = ""


class StoryScriptSchema(BaseModel):
    title_en: str
    title_zh: str
    full_story_outline_zh: str
    split_reason_zh: str
    character_bible_en: str
    protagonist_summary_zh: str = ""
    setting_en: str = ""
    art_style_en: str = ""
    theme_summary_zh: str = ""
    review_questions: list[str] = Field(default_factory=list, max_length=3)
    pages: list[ScriptPage] = Field(min_length=3, max_length=10)


def build_storybook_prompts(
    *,
    age_years: float,
    protagonist: str,
    setting: str,
    theme: str,
    custom_idea: str,
    art_style_key: str = "watercolor",
    page_count: int | None = None,
    child_name: str = "",
    child_interests: list[str] | None = None,
    sequel_context: str = "",
) -> tuple[str, str]:
    """Build system and user prompts enforcing cultural fidelity, rich prose, and tailored art."""
    sys_prompt = (
        "You are a master bilingual children's picture-book author, folklore/history editor, "
        "and art director creating heirloom hardcover picture books for families, tailored to the supplied reader age.\n"
        "Strict Creative Rules:\n"
        "1. CLASSICAL MYTH, HISTORY & FOLKLORE FIDELITY (HIGHEST PRIORITY): "
        "If the prompt references any known Chinese or world myth, legend, idiom, historical tale, "
        "or classic fairy tale (e.g., 女娲补天, 精卫填海, 愚公移山, 后羿射日, 大闹天宫, 曹冲称象, 丑小鸭), "
        "you MUST stay faithful to its authentic classical plot arc, causes, and iconic details! "
        "Identify the requested version; if none is named, use one coherent traditional account. "
        "For 女娲补天 default to 淮南子·览冥训: begin with the four supports collapsing and floods and fire; "
        "retain the five-colored stones, turtle pillars, black dragon of Jizhou and reed ash. "
        "共工撞不周山 is told separately in 天文训. Combine versions only when explicitly requested; "
        "identify such a retelling in split_reason_zh. Distinguish legends from documented history. "
        "Tell classical stories in vivid, warm, epic, child-friendly prose (avoid gore/horror, "
        "but NEVER erase iconic lore or flatten it into generic 'pick stones in a basket and climb a hill').\n"
        "2. DECOUPLED BILINGUAL RICHNESS (ZERO TELEGRAM STUBS): "
        "Each page's `chinese_caption` MUST be 35 to 85 Chinese characters (2 to 3 vivid, musical "
        "storytelling sentences with actions, sensory imagery, and emotion—like a published picture book). "
        "NEVER write 4–12 character labels or summaries like '攀登高山。' or '和平的彩虹。'! "
        "Each page's `english_text` MUST be 10 to 22 natural, expressive English words (1–2 complete "
        "sentences) echoing that exact page's story beat, with 2–3 `highlight_words` taken from it.\n"
        "3. TIGHT PACING & ZERO FILLER: Dynamically split into 3 to 10 pages (classic myths/adventures "
        "typically 6–8 pages; cozy bedtime vignettes 4–5 pages). EVERY page must advance a new plot "
        "event and distinct visual scene—NEVER pad the ending with 2–3 repetitive 'peace/rainbow/harmony' pages.\n"
        "4. CULTURALLY TAILORED ART DIRECTION: Invent `art_style_en` matching the story's cultural "
        "world (Chinese myths/history -> traditional Chinese gongbi ink-line & mineral-pigment watercolor "
        "picture-book art with blue-green shanshui mountains, swirling auspicious clouds, warm xuan paper, "
        "and clothing appropriate to the particular period or legend; playful modern/animal stories -> hand-painted watercolor & gouache "
        "picture-book art). Respect ONLY explicitly provided template fields; invent original fitting "
        "elements for omitted fields.\n"
        "5. CONSISTENT VISUAL STORYBOARD: Lock `character_bible_en` (appearance, costume/features, props), "
        "`setting_en`, concise `protagonist_summary_zh` (2–10 Chinese chars), concise `theme_summary_zh` "
        "(2–10 Chinese chars), `split_reason_zh` (1 short Chinese sentence), and rich 35–65 word "
        "`scene_illustration_en` per page (framing, pose, action, lighting, foreground/background). "
        "6. INTERACTIVE CO-READING: For EVERY page include 1 gentle Chinese `parent_prompt_zh` question "
        "for parent-child read-aloud, and include 2 playful comprehension `review_questions` in Chinese "
        "at the end of the book."
    )
    lines = [f"Target reader age: {age_years} years old (parent-child read-aloud picture book)."]
    if page_count in (4, 6, 8):
        lines.append(f"Preferred page count: EXACTLY {page_count} well-paced pages.")
    if art_style_key and art_style_key != "watercolor":
        lines.append(f"Requested art style direction: {resolve_storybook_art_style(art_style_key)}.")
    if child_name.strip():
        interests_str = ", ".join((child_interests or [])[:4])
        lines.append(
            f"Weave the child's nickname '{child_name.strip()}' warmly into the protagonist/hero"
            + (f" (favorite things: {interests_str})." if interests_str else ".")
        )
    if sequel_context.strip():
        lines.append(sequel_context.strip())
    if custom_idea:
        lines.append(f"Primary story prompt / idea from parent or child: {custom_idea}")
    if protagonist:
        lines.append(f"Optional protagonist template: {protagonist}")
    if setting:
        lines.append(f"Optional setting template: {setting}")
    if theme:
        lines.append(f"Optional theme template: {theme}")
    if not custom_idea:
        lines.append(
            "No custom sentence provided—invent a vivid, heartwarming complete story arc from the selected template."
        )
    return sys_prompt, "\n".join(lines)


def is_terse_story_script(script: StoryScriptSchema) -> bool:
    """Detect telegram-style stub scripts (e.g., 5-char headings instead of real picture-book prose)."""
    return any(
        not 35 <= len(re.findall(r"[\u3400-\u9fff]", page.chinese_caption)) <= 85
        or not 10
        <= len(re.findall(r"[A-Za-zÀ-ÖØ-öø-ÿ]+(?:['’-][A-Za-zÀ-ÖØ-öø-ÿ]+)*", page.english_text))
        <= 22
        for page in script.pages
    )


def _short_idea_title(idea: str) -> str:
    compact = re.sub(r"\s+", " ", idea).strip().rstrip("。！？!?.,")
    if len(compact) <= 14:
        return compact or "奇思妙想绘画故事"
    return f"{compact[:13]}…"


def build_fallback_dynamic_script(
    protagonist: str = "",
    setting: str = "",
    theme: str = "",
    custom_idea: str = "",
) -> StoryScriptSchema:
    """Dynamically split a freeform sentence, pasted story, or template arc into 4-10 pages."""
    clean_hero = protagonist.strip()
    clean_setting = setting.strip()
    clean_theme = theme.strip()
    clean_idea = custom_idea.strip()

    if not (clean_hero or clean_setting or clean_theme) and nuwa_retelling.requests_nuwa_retelling(
        clean_idea
    ):
        return StoryScriptSchema(
            title_zh="女娲补天",
            title_en="Nüwa Mends the Sky",
            full_story_outline_zh="女娲炼石补天、立四极、平龙患、以芦灰止水。",
            split_reason_zh="据《淮南子·览冥训》改编，按灾变、补天与止水分镜。",
            character_bible_en=nuwa_retelling.CHARACTER,
            protagonist_summary_zh="女娲",
            art_style_en=nuwa_retelling.ART_STYLE,
            setting_en=nuwa_retelling.SETTING,
            theme_summary_zh="守护苍生",
            pages=[
                ScriptPage(
                    chinese_caption=zh,
                    english_text=en,
                    highlight_words=words,
                    scene_illustration_en=scene,
                )
                for zh, en, words, scene in nuwa_retelling.PAGES
            ],
        )

    sentences = re.findall(r"[^。！？!?.\n]+[。！？!?.]*", clean_idea)
    sentences = [s.strip() for s in sentences if s.strip()]
    if len(sentences) >= 3:
        count = min(10, len(sentences))
        capped = [
            " ".join(sentences[i * len(sentences) // count : (i + 1) * len(sentences) // count])
            for i in range(count)
        ]
        hero_en = clean_hero or "our cheerful storybook friend"
        place_en = clean_setting or "in a warm storybook world"
        title_zh = _short_idea_title(sentences[0]) if not clean_hero else f"{clean_hero}的故事"
        pages = [
            ScriptPage(
                english_text=f"Page {i + 1}: Look closely at {hero_en} {place_en}!",
                chinese_caption=sent,
                highlight_words=["look", "closely"],
                scene_illustration_en=f"{hero_en} {place_en}, scene {i + 1}: {sent}",
            )
            for i, sent in enumerate(capped)
        ]
        return StoryScriptSchema(
            title_en=f"{hero_en.title()} Story" if clean_hero else "A Magical Picture Story",
            title_zh=title_zh,
            full_story_outline_zh=clean_idea,
            split_reason_zh=f"根据输入故事的 {len(pages)} 个情节段落自动拆分为 {len(pages)} 页画面",
            character_bible_en=f"adorable {hero_en} with warm expressive eyes and cozy details",
            protagonist_summary_zh=clean_hero or "故事主角",
            setting_en=place_en,
            art_style_en=DEFAULT_ART_STYLE_EN,
            theme_summary_zh=clean_theme or "自由想象",
            pages=pages,
        )

    if clean_idea and not (clean_hero or clean_setting or clean_theme):
        short_title = _short_idea_title(clean_idea)
        idea_beats = [
            (
                "One cozy day, a wonderful little adventure begins right before our eyes!",
                f"故事在温柔的晨光里缓缓展开：{clean_idea}，一场奇妙的旅程就此启程。",
                ["cozy", "adventure"],
                f"establishing wide watercolor scene introducing the story: {clean_idea}",
            ),
            (
                "Along the way, our little friend discovers a sparkling new surprise ahead!",
                "一路上，小主角好奇地向前探索，穿过清风和云彩，发现了闪闪发亮的新惊喜。",
                ["friend", "surprise"],
                f"mid-journey discovery scene with glowing magical details inspired by: {clean_idea}",
            ),
            (
                "With a brave heart and bright ideas, everything turns out wonderfully!",
                "面对意想不到的小考验，小主角鼓起勇气、开动脑筋，用温暖而聪明的办法实现了心愿。",
                ["brave", "wonderfully"],
                f"heartwarming climax moment showing kindness and joy for: {clean_idea}",
            ),
            (
                "Under the soft golden sky, everyone smiles together and shares the happy memory.",
                "暖暖的晚霞洒满天空，伙伴们紧紧拥抱、开心微笑，把这趟美妙的经历藏进了心底。",
                ["golden", "smiles"],
                f"cozy sunset celebration finale with gentle warm light for: {clean_idea}",
            ),
        ]
        return StoryScriptSchema(
            title_en="A Wonderful Picture Story",
            title_zh=short_title,
            full_story_outline_zh=clean_idea,
            split_reason_zh="按一句话灵感自动展开起承转合，拆分为 4 页水彩绘本",
            character_bible_en=f"expressive storybook main character faithfully matching: {clean_idea}",
            protagonist_summary_zh="灵感小主角",
            setting_en=f"enchanting children's storybook world inspired by: {clean_idea}",
            art_style_en=DEFAULT_ART_STYLE_EN,
            theme_summary_zh="一句话原创",
            pages=[
                ScriptPage(
                    english_text=en,
                    chinese_caption=zh,
                    highlight_words=hw,
                    scene_illustration_en=sc,
                )
                for en, zh, hw, sc in idea_beats
            ],
        )

    hero_en = clean_hero or "a friendly little storybook companion"
    place_en = clean_setting or "in a warm sunlit meadow"
    theme_zh = clean_theme or "快乐探险"
    is_bedtime = "晚安" in theme_zh or "哄睡" in theme_zh
    raw_beats = [
        (
            f"One bright morning, {hero_en} wakes up happily {place_en}.",
            f"清晨的阳光暖洋洋地洒下来，{hero_en}伸个大懒腰，开心地准备出发探险啦。"
            + (f"（小愿望：{clean_idea}）" if clean_idea else ""),
            ["morning", "bright"],
            f"wide morning view {place_en}, waking up happily",
        ),
        (
            "Look! A mysterious little trail of footprints winds behind the green bushes.",
            "咦，快看呀！青青的草丛后面忽然出现了一串神秘的小脚印，正通向远方。",
            ["look", "green"],
            f"curiously inspecting tiny footprints near bushes {place_en}",
        ),
        (
            "Oh no, a splashing silver stream blocks the winding woodland path!",
            "哎呀，一条哗啦啦流淌的小溪挡住了去路，河水亮晶晶的，该怎么过去呢？",
            ["silver", "stream"],
            f"standing by a narrow sparkling stream looking thoughtful {place_en}",
        ),
        (
            "Working together, they place a mossy wooden plank across the sparkling water.",
            f"大家一起动脑筋，围绕“{theme_zh}”齐心协力搬来结实的木板，搭起了一座小木桥！",
            ["together", "water"],
            f"teaming up happily to place a small wooden bridge over the stream {place_en}",
        ),
        (
            "Hooray! Across the bridge shines a woven basket full of sweet red berries!",
            "太棒啦！顺利走过小木桥后，树影下正闪耀着满满一篮香喷喷的红果子！",
            ["sweet", "red"],
            f"celebrating beside a woven basket of red berries {place_en}",
        ),
        (
            "Under the warm golden sunset, the friends rest together and smile goodnight.",
            "金色的晚霞温柔地铺满天边，好朋友们走到林边，依偎着坐下，带着甜甜的笑容道晚安。",
            ["friends", "sunset"],
            f"sitting together at the forest edge under a warm golden sunset {place_en}",
        ),
    ]
    selected = [raw_beats[i] for i in (0, 2, 3, 5)] if is_bedtime else raw_beats
    return StoryScriptSchema(
        title_en=f"The {hero_en.title()} Tale",
        title_zh=f"{hero_en}的{theme_zh}之旅",
        full_story_outline_zh=clean_idea or "完整起承转合绘本故事",
        split_reason_zh=f"按故事的 {len(selected)} 个自然画面转场拆分为 {len(selected)} 页",
        character_bible_en=f"adorable {hero_en} wearing a tiny red polka-dot scarf",
        protagonist_summary_zh=clean_hero or "绘本小主角",
        setting_en=place_en,
        art_style_en=DEFAULT_ART_STYLE_EN,
        theme_summary_zh=theme_zh,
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

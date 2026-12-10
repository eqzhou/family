"""Tests for one-sentence freeform storybook generation, optional templates, and repaint consistency."""

from __future__ import annotations

from pathlib import Path

from auth_test_support import authenticated_client
from auth_test_support import create_seeded_app as create_app
from qinzi_hub.domain.models import ModelTier
from qinzi_hub.gateway.image_studio import ImageRenderResult
from qinzi_hub.gateway.mock_gateway import DeterministicMockAdapter


class _CapturingStorybookGateway(DeterministicMockAdapter):
    """Captures LLM prompts and image prompts for one-sentence storybook & repaint tests."""

    def __init__(self) -> None:
        super().__init__()
        self.user_prompts: list[str] = []
        self.image_prompts: list[str] = []

    def complete_structured(
        self, *, tier: ModelTier, system_prompt: str, user_prompt: str, response_model
    ):  # type: ignore[override]
        _ = (tier, system_prompt)
        self.user_prompts.append(user_prompt)
        if response_model.__name__ == "StoryScriptSchema":
            return response_model(
                title_en="Hedgehog's Moon Cake",
                title_zh="小刺猬的月亮蛋糕",
                full_story_outline_zh="小刺猬坐着热气球去给月亮送草莓蛋糕。",
                split_reason_zh="按 3 个画面转场拆分为 3 页",
                character_bible_en="tiny round hedgehog wearing a knitted blue star scarf",
                protagonist_summary_zh="热气球小刺猬",
                setting_en="a twilight lavender sky with a smiling crescent moon",
                theme_summary_zh="温暖分享与勇气",
                pages=[
                    {
                        "english_text": "Little hedgehog packs a sweet strawberry cake to take to the moon.",
                        "chinese_caption": "小刺猬把刚烤好的草莓蛋糕轻轻放进篮子，盖上干净的小手帕。他抬头看看弯弯的月亮，解开了热气球的绳结。",
                        "highlight_words": ["cake", "sweet"],
                        "scene_illustration_en": "hedgehog packing a strawberry cake beside a hot-air balloon",
                    },
                    {
                        "english_text": "Up floats the bright balloon into the starry sky above the sleeping hills.",
                        "chinese_caption": "热气球载着小刺猬升上夜空，穿过一朵又一朵软绵绵的云。他紧紧护住篮子，闻见了草莓的甜香。",
                        "highlight_words": ["balloon", "sky"],
                        "scene_illustration_en": "colorful hot-air balloon drifting through twinkling clouds",
                    },
                    {
                        "english_text": "The smiling moon shares the cake with little hedgehog among the stars.",
                        "chinese_caption": "月亮弯下腰来接住篮子，又给小刺猬留了最大的一块。他们肩并肩坐着，望着热气球在星星中轻轻摇晃。",
                        "highlight_words": ["moon", "shares"],
                        "scene_illustration_en": "hedgehog sitting on a glowing crescent moon eating cake",
                    },
                ],
            )
        return None

    def render_drawing(
        self,
        safe_prompt: str,
        *,
        sketch_png_bytes: bytes | None = None,
        slot_offset: int = 0,
    ) -> ImageRenderResult:
        _ = (sketch_png_bytes, slot_offset)
        self.image_prompts.append(safe_prompt)
        return ImageRenderResult(image_bytes=b"WEBP-fake", ext="webp", model_used="mock-art")


def test_one_sentence_storybook_and_repaint_context(tmp_path: Path) -> None:
    gw = _CapturingStorybookGateway()
    app = create_app(db_path=tmp_path / "story.db", gateway=gw, access_passcode="")
    client = authenticated_client(app)

    # Empty submission (neither sentence nor template) is rejected cleanly
    assert client.post("/api/storybooks/generate", json={"child_id": "sister"}).status_code == 422

    # Pure one-sentence generation works without forced template fields
    idea = "一只怕黑的小刺猬，坐着热气球给月亮送草莓蛋糕"
    res = client.post(
        "/api/storybooks/generate",
        json={"child_id": "sister", "custom_idea": idea, "wait_for_images": True},
    )
    assert res.status_code == 200
    book = res.json()
    assert book["title_zh"] == "小刺猬的月亮蛋糕"
    assert book["protagonist"] == "热气球小刺猬"
    assert book["story_idea_zh"] == idea
    assert len(book["pages"]) == 3
    assert all(p["image_url"] for p in book["pages"])
    assert idea in gw.user_prompts[0]
    assert "duck" not in gw.user_prompts[0].lower()
    assert "Optional protagonist template" not in gw.user_prompts[0]

    # Single-page repaint reuses persisted character_bible_en, setting_en, and scene_illustration_en
    repaint = client.post(f"/api/storybooks/sister/{book['id']}/pages/2/repaint")
    assert repaint.status_code == 200
    repaint_prompt = gw.image_prompts[-1]
    assert "knitted blue star scarf" in repaint_prompt
    assert "twilight lavender sky" in repaint_prompt
    assert "drifting through twinkling clouds" in repaint_prompt


def test_offline_fallback_supports_one_sentence_and_partial_template(tmp_path: Path) -> None:
    app = create_app(
        db_path=tmp_path / "offline.db",
        gateway=DeterministicMockAdapter(),
        access_passcode="",
    )
    client = authenticated_client(app)

    # Pure one-sentence offline fallback produces 4 pages without forcing ducks/pond
    idea = "小企鹅背着热可可去给小熊过生日"
    r1 = client.post(
        "/api/storybooks/generate",
        json={"child_id": "sister", "custom_idea": idea, "wait_for_images": True},
    )
    assert r1.status_code == 200
    b1 = r1.json()
    assert len(b1["pages"]) == 4
    assert idea in b1["pages"][0]["chinese_caption"]
    assert "duck" not in b1["title_en"].lower()

    # Partial template (theme only) also works cleanly
    r2 = client.post(
        "/api/storybooks/generate",
        json={"child_id": "sister", "theme": "晚安月亮哄睡故事", "wait_for_images": True},
    )
    assert r2.status_code == 200
    assert len(r2.json()["pages"]) == 4


class _TerseThenRichMythGateway(DeterministicMockAdapter):
    """Returns a stubby draft first, then a rich faithful Nuwa myth with Chinese art style."""

    def __init__(self) -> None:
        super().__init__()
        self.calls = 0
        self.image_prompts: list[str] = []

    def complete_structured(
        self, *, tier: ModelTier, system_prompt: str, user_prompt: str, response_model
    ):  # type: ignore[override]
        _ = (tier, system_prompt, user_prompt)
        self.calls += 1
        if response_model.__name__ != "StoryScriptSchema":
            return None
        if self.calls == 1:
            return response_model(
                title_en="Nuwa",
                title_zh="女娲补天",
                full_story_outline_zh="太简略",
                split_reason_zh="简略3页",
                character_bible_en="Nuwa in robe",
                pages=[
                    {
                        "english_text": "Sky cracked.",
                        "chinese_caption": "天裂开了。",
                        "highlight_words": ["sky"],
                        "scene_illustration_en": "cracked sky",
                    },
                    {
                        "english_text": "Climbing hills.",
                        "chinese_caption": "攀登高山。",
                        "highlight_words": ["hills"],
                        "scene_illustration_en": "hill",
                    },
                    {
                        "english_text": "Peace rainbow.",
                        "chinese_caption": "和平彩虹。",
                        "highlight_words": ["peace"],
                        "scene_illustration_en": "rainbow",
                    },
                ],
            )
        return response_model(
            title_en="Nuwa Mends the Heavens",
            title_zh="女娲补天",
            full_story_outline_zh="四极倾覆，天倾地陷，女娲炼五彩石补天、立四极、止洪水。",
            split_reason_zh="按上古神话核心因果拆分为 3 页",
            character_bible_en="Nuwa, ancient Chinese goddess in flowing Han silk robes with luminous halo",
            protagonist_summary_zh="女娲",
            setting_en="mythical ancient Chinese mountains and swirling celestial clouds",
            art_style_en="traditional Chinese gongbi ink-line and blue-green mineral watercolor on xuan paper",
            theme_summary_zh="上古神话·守护苍生",
            pages=[
                {
                    "english_text": "When the great pillars fell, the sky cracked and wild floods poured down.",
                    "chinese_caption": "很久以前，支撑天地四方的柱子倒下了，大地深深裂开，苍穹也跟着摇晃起来，天河之水倾泻而下，大地一片慌乱。",
                    "highlight_words": ["pillars", "floods"],
                    "scene_illustration_en": "four immense pillars falling under swirling storm clouds",
                },
                {
                    "english_text": "Goddess Nuwa gathered five-colored stones and melted them in sacred fire to mend the sky.",
                    "chinese_caption": "善良的女娲心疼受苦的人们，四处寻来红黄蓝白黑五色奇石，架起熊熊神火日夜熔炼成闪亮的五彩石浆。",
                    "highlight_words": ["stones", "fire"],
                    "scene_illustration_en": "Nuwa tending a glowing furnace melting five-colored stones into radiant liquid",
                },
                {
                    "english_text": "With mighty pillars holding up the heavens and reed ash calming the floods, peace returned.",
                    "chinese_caption": "女娲以五彩神石补好天窟窿，又立起四根擎天巨柱撑稳天空，烧起芦灰止住洪水，人间重归祥和安宁。",
                    "highlight_words": ["heavens", "peace"],
                    "scene_illustration_en": "Nuwa sealing the celestial dome as rainbow clouds glow above peaceful villages",
                },
            ],
        )

    def render_drawing(
        self,
        safe_prompt: str,
        *,
        sketch_png_bytes: bytes | None = None,
        slot_offset: int = 0,
    ) -> ImageRenderResult:
        _ = (sketch_png_bytes, slot_offset)
        self.image_prompts.append(safe_prompt)
        return ImageRenderResult(image_bytes=b"WEBP-fake", ext="webp", model_used="mock-art")


def test_terse_draft_auto_expands_and_preserves_chinese_art_style(tmp_path: Path) -> None:
    gw = _TerseThenRichMythGateway()
    app = create_app(db_path=tmp_path / "myth.db", gateway=gw, access_passcode="")
    client = authenticated_client(app)

    res = client.post(
        "/api/storybooks/generate",
        json={"child_id": "sister", "custom_idea": "画一遍女娲补天的故事", "wait_for_images": True},
    )
    assert res.status_code == 200
    assert gw.calls == 2
    book = res.json()
    assert "四方" in book["pages"][0]["chinese_caption"]
    assert "神火" in book["pages"][1]["chinese_caption"]
    assert "gongbi" in book["art_style_en"].lower()
    assert "gongbi" in gw.image_prompts[0].lower()
    assert "beatrix potter" not in gw.image_prompts[0].lower()

    # Repaint also preserves the Chinese gongbi art style
    rep = client.post(f"/api/storybooks/sister/{book['id']}/pages/1/repaint")
    assert rep.status_code == 200
    assert "gongbi" in gw.image_prompts[-1].lower()

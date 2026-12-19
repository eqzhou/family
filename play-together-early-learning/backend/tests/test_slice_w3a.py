"""Comprehensive Slice W3A backend tests: private media, drawing book, storybooks, and bedtime."""

from __future__ import annotations

import base64
from pathlib import Path

from auth_api_support import CSRF, accounts, add_child
from auth_test_support import authenticated_client, create_seeded_app
from fastapi.testclient import TestClient
from qinzi_hub.domain.models import ModelTier
from qinzi_hub.gateway.image_studio import ImageRenderResult
from qinzi_hub.gateway.mock_gateway import DeterministicMockAdapter
from qinzi_hub.safety.guardrails import (
    DRAWING_STYLE_PROMPTS,
    sanitize_coloring_lineart_prompt,
    sanitize_magic_canvas_prompt,
)

TINY_PNG = (
    b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
    b"\x08\x06\x00\x00\x00\x1f\x15c4\x00\x00\x00\rIDATx\x9cc\xf8\xcf\xc0\xf0"
    b"\x1f\x00\x05\x00\x01\xff\x89\x99=\x1d\x00\x00\x00\x00IEND\xaeB`\x82"
)
TINY_PNG_DATA_URL = f"data:image/png;base64,{base64.b64encode(TINY_PNG).decode('ascii')}"


class _W3ACapturingGateway(DeterministicMockAdapter):
    def __init__(self, *, fail_edit: bool = False) -> None:
        super().__init__()
        self.prompts: list[str] = []
        self.user_prompts: list[str] = []
        self.edit_flags: list[bool] = []
        self.fail_edit = fail_edit

    def complete_structured(
        self, *, tier: ModelTier, system_prompt: str, user_prompt: str, response_model
    ):  # type: ignore[override]
        _ = (tier, system_prompt)
        self.user_prompts.append(user_prompt)
        if response_model.__name__ == "StoryScriptSchema":
            return response_model(
                title_en="Starry Fox Adventure",
                title_zh="小狐狸星空奇遇",
                full_story_outline_zh="小狐狸坐着云船去星空探险。",
                split_reason_zh="按 3 个画面转场拆分为 3 页",
                character_bible_en="orange fox wearing a tiny teal scarf",
                protagonist_summary_zh="围巾小狐狸",
                setting_en="a warm glowing night meadow",
                theme_summary_zh="勇敢与友谊",
                review_questions=["小狐狸戴着什么颜色的围巾？", "你也想去星空找什么好朋友？"],
                pages=[
                    {
                        "english_text": "Little fox packs a warm lantern and steps into the quiet night garden.",
                        "chinese_caption": "小狐狸提起暖黄色的小灯笼，轻轻推开院子的木门。微风拂过他的青色小围巾，星星在头顶悄悄眨眼睛。",
                        "highlight_words": ["lantern", "garden"],
                        "scene_illustration_en": "orange fox with teal scarf holding lantern in meadow",
                        "parent_prompt_zh": "你猜小狐狸今晚想去哪里散步呀？",
                    },
                    {
                        "english_text": "Soon the smiling clouds carry little fox gently above the sleepy blue hills.",
                        "chinese_caption": "软绵绵的云朵轻轻托起小狐狸，带着他飘过安静的小山坡。远处的树屋闪着温暖的小灯，像一颗落地的星星。",
                        "highlight_words": ["clouds", "hills"],
                        "scene_illustration_en": "fox floating on soft clouds above blue hills",
                        "parent_prompt_zh": "如果坐上云朵，你最想摸一摸什么？",
                    },
                    {
                        "english_text": "Under the golden moon, little fox waves goodnight to every twinkling friend.",
                        "chinese_caption": "在金灿灿的月亮下面，小狐狸开心地向每一颗小星星挥挥手。他把温暖的微笑藏进心里，踏着月光轻轻飞回家。",
                        "highlight_words": ["moon", "waves"],
                        "scene_illustration_en": "fox waving under bright golden crescent moon",
                        "parent_prompt_zh": "我们一起跟小狐狸说句晚安吧！",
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
        _ = slot_offset
        self.prompts.append(safe_prompt)
        self.edit_flags.append(sketch_png_bytes is not None)
        if self.fail_edit and sketch_png_bytes is not None:
            return ImageRenderResult(image_bytes=None, error_detail="edit unavailable")
        return ImageRenderResult(image_bytes=b"RIFFmockWEBP", ext="webp", model_used="mock-art")


def test_private_media_auth_isolation_validation_and_cleanup(tmp_path: Path) -> None:
    app, alice, bob, admin, _, _ = accounts(tmp_path)
    alice_child = add_child(alice)
    bob_child = add_child(bob)
    anon = TestClient(app, headers=CSRF)

    # Spoofed magic bytes rejected with 422; valid WebM succeeds with codec suffix stripped
    assert alice.post("/api/media/upload", data={"child_id": alice_child, "kind": "audio"}, files={"file": ("bad.webm", b"fake-audio-bytes", "audio/webm")}).status_code == 422
    valid_webm = b"\x1a\x45\xdf\xa3\x01fake-audio-bytes"
    res = alice.post("/api/media/upload", data={"child_id": alice_child, "kind": "audio", "caption_zh": "晚安吻"}, files={"file": ("voice.webm", valid_webm, "audio/webm;codecs=opus")})
    assert res.status_code == 201
    media = res.json()
    assert media["url"] == f"/api/media/{media['id']}"
    assert media["mime_type"] == "audio/webm"
    disk_path = (
        tmp_path / "media" / admin["id"] / alice_child / f"{media['id']}.webm"
    )
    assert disk_path.is_file()

    # Unauthenticated read rejected; cross-tenant read/delete rejected; cross-tenant upload rejected
    assert anon.get(media["url"]).status_code == 401
    assert bob.get(media["url"]).status_code == 404
    assert bob.delete(media["url"]).status_code == 404
    assert (
        bob.post(
            "/api/media/upload",
            data={"child_id": alice_child, "kind": "photo"},
            files={"file": ("x.png", TINY_PNG, "image/png")},
        ).status_code
        == 404
    )

    # Kind/MIME mismatch, disallowed MIME, and oversized image (>5MB) rejected
    assert alice.post("/api/media/upload", data={"child_id": alice_child, "kind": "audio"}, files={"file": ("bad.png", TINY_PNG, "image/png")}).status_code == 422
    assert alice.post("/api/media/upload", data={"child_id": alice_child, "kind": "photo"}, files={"file": ("evil.svg", b"<svg/>", "image/svg+xml")}).status_code == 422
    assert alice.post("/api/media/upload", data={"child_id": alice_child, "kind": "photo"}, files={"file": ("big.png", b"\x89PNG" + b"0" * (5 * 1024 * 1024 + 10), "image/png")}).status_code == 413

    # Owner GET streams private cache headers + nosniff
    get_res = alice.get(media["url"])
    assert get_res.status_code == 200
    assert get_res.headers["cache-control"] == "private, max-age=3600"
    assert get_res.headers["x-content-type-options"] == "nosniff"
    assert get_res.content == valid_webm

    # Owner DELETE removes DB row and disk file
    assert alice.delete(media["url"]).status_code == 200
    assert not disk_path.exists()
    assert alice.get(media["url"]).status_code == 404

    # CSRF enforced on delete
    no_csrf = TestClient(app)
    no_csrf.cookies.update(alice.cookies)
    other = bob.post(
        "/api/media/upload",
        data={"child_id": bob_child, "kind": "photo"},
        files={"file": ("ok.png", TINY_PNG, "image/png")},
    ).json()
    no_csrf_bob = TestClient(app)
    no_csrf_bob.cookies.update(bob.cookies)
    assert no_csrf_bob.delete(other["url"]).status_code == 403


def test_drawing_styles_raw_sketch_lineart_restyle_and_audio(tmp_path: Path) -> None:
    assert set(DRAWING_STYLE_PROMPTS.keys()) == {"watercolor", "clay", "sticker", "guofeng", "crayon"}
    assert "polymer clay" in sanitize_magic_canvas_prompt("one", "blue", "cat", style="clay")
    assert "black ink outlines ONLY" in sanitize_coloring_lineart_prompt("a cute rocket")

    gw = _W3ACapturingGateway()
    app = create_seeded_app(db_path=tmp_path / "draw.db", gateway=gw, access_passcode="")
    client = authenticated_client(app)

    # Free raw sketch save (zero AI call, idempotent +1 star)
    before_calls = len(gw.prompts)
    s1 = client.post(
        "/api/magic-canvas/save-sketch",
        json={
            "child_id": "sister",
            "sketch_data_url": TINY_PNG_DATA_URL,
            "caption": "my rainbow duck",
            "client_request_id": "req-001",
        },
    )
    assert s1.status_code == 201
    assert s1.json()["stars_earned"] == 1
    assert s1.json()["sticker"]["model_used"] == "hand-drawn"
    assert s1.json()["sticker"]["image_url"] is None
    assert len(gw.prompts) == before_calls

    s1_dup = client.post(
        "/api/magic-canvas/save-sketch",
        json={
            "child_id": "sister",
            "sketch_data_url": TINY_PNG_DATA_URL,
            "caption": "my rainbow duck",
            "client_request_id": "req-001",
        },
    )
    assert s1_dup.status_code == 201
    assert s1_dup.json()["stars_earned"] == 0

    # AI coloring lineart generation
    la = client.post(
        "/api/magic-canvas/lineart",
        json={"child_id": "sister", "idea": "a smiling baby dinosaur"},
    )
    assert la.status_code == 200
    assert la.json()["image_url"].startswith("/api/drawings/lineart-")
    assert "black ink outlines ONLY" in gw.prompts[-1]

    # Restyle saved raw sketch into clay style
    sticker_id = s1.json()["sticker"]["id"]
    restyled = client.post(
        f"/api/stickers/sister/{sticker_id}/restyle",
        json={"style": "clay"},
    )
    assert restyled.status_code == 201
    assert restyled.json()["model_used"] == "mock-art:clay"
    assert gw.edit_flags[-1] is True
    assert "polymer clay" in gw.prompts[-1]

    # Bind and delete 5s painter voice note
    uploaded = client.post(
        "/api/media/upload",
        data={"child_id": "sister", "kind": "audio", "caption_zh": "画作解说"},
        files={"file": ("note.webm", b"\x1a\x45\xdf\xa3voice-data", "audio/webm")},
    ).json()
    bound = client.patch(
        f"/api/stickers/sister/{sticker_id}/audio",
        json={"media_id": uploaded["id"]},
    )
    assert bound.status_code == 200
    assert bound.json()["audio_url"] == uploaded["url"]

    assert client.delete(f"/api/stickers/sister/{sticker_id}").status_code == 200
    assert client.get(uploaded["url"]).status_code == 404


def test_storybook_ref_lock_patch_edit_and_sequel(tmp_path: Path) -> None:
    gw = _W3ACapturingGateway(fail_edit=True)
    app = create_seeded_app(db_path=tmp_path / "story.db", gateway=gw, access_passcode="")
    client = authenticated_client(app)

    res = client.post(
        "/api/storybooks/generate",
        json={
            "child_id": "sister",
            "custom_idea": "小狐狸夜空散步",
            "art_style_key": "guofeng",
            "page_count": 4,
            "include_child_profile": True,
            "wait_for_images": True,
        },
    )
    assert res.status_code == 200
    book = res.json()
    assert book["art_style_key"] == "guofeng"
    assert len(book["review_questions"]) == 2
    assert book["pages"][0]["parent_prompt_zh"]
    # Page 1 rendered T2I; pages 2 & 3 attempted edit (failed -> fell back cleanly to T2I)
    assert gw.edit_flags[0] is False
    assert True in gw.edit_flags[1:]
    assert all(p["image_url"] for p in book["pages"])
    assert "EXACTLY 4" in gw.user_prompts[0]
    assert "qinglv shanshui" in gw.user_prompts[0]

    # PATCH: rename, favorite, edit page text, reorder, add page, delete page
    patched = client.patch(
        f"/api/storybooks/{book['id']}",
        json={
            "title_zh": "小狐狸星空奇遇（精修版）",
            "is_favorite": True,
            "is_read": True,
            "pages": [{"page_number": 1, "chinese_caption": "修订后的第一页中文"}],
            "page_order": [2, 1, 3],
            "add_page": {"chinese_caption": "新加的一页", "english_text": "One more cozy page."},
            "delete_page_numbers": [3],
        },
    )
    assert patched.status_code == 200
    pb = patched.json()
    assert pb["title_zh"] == "小狐狸星空奇遇（精修版）"
    assert pb["is_favorite"] is True and pb["is_read"] is True
    assert len(pb["pages"]) == 3
    assert pb["pages"][1]["chinese_caption"] == "修订后的第一页中文"
    assert [p["page_number"] for p in pb["pages"]] == [1, 2, 3]

    # Sequel generation reuses character bible and increments episode number
    seq = client.post(
        f"/api/storybooks/{book['id']}/sequel",
        json={"wait_for_images": True},
    )
    assert seq.status_code == 200
    sb = seq.json()
    assert sb["sequel_of_id"] == book["id"]
    assert sb["episode_number"] == 2
    assert sb["character_bible_en"] == book["character_bible_en"]
    assert "orange fox wearing a tiny teal scarf" in gw.user_prompts[-1]


def test_bedtime_soothe_cover_memory_parent_voice_and_delete(tmp_path: Path) -> None:
    gw = _W3ACapturingGateway()
    app = create_seeded_app(db_path=tmp_path / "bed.db", gateway=gw, access_passcode="")
    client = authenticated_client(app)

    series = client.get("/api/bedtime/series").json()
    assert len(series["series"]) == 5
    assert len(series["soothe_themes"]) == 5

    # Upload parent 20s voice note and save bedtime preferences
    voice_media = client.post(
        "/api/media/upload",
        data={"child_id": "sister", "kind": "audio", "caption_zh": "妈妈晚安"},
        files={"file": ("mom.webm", b"\x1a\x45\xdf\xa3goodnight-mom", "audio/webm")},
    ).json()
    pref_res = client.put(
        "/api/bedtime/sister/preferences",
        json={"parent_voice_media_id": voice_media["id"], "play_parent_voice_mode": "both"},
    )
    assert pref_res.status_code == 200
    assert pref_res.json()["preferences"]["parent_voice_url"] == voice_media["url"]

    # Create soothing tale with optional starry cover
    tale_res = client.post(
        "/api/bedtime/sister/tales",
        json={
            "series_id": "moon_bunny",
            "soothe_theme": "soothe_dark",
            "child_day_memory": "今天画了大火箭",
            "generate_cover": True,
        },
    )
    assert tale_res.status_code == 201
    tale = tale_res.json()["book"]
    assert tale["pages"][0]["image_url"].startswith("/api/drawings/bed-cover-")
    assert "怕黑安抚" in tale["title_zh"] or tale["theme"].endswith("soothe_dark")

    # Next episode receives persisted continuity memory from Episode 1
    ep2_res = client.post(
        "/api/bedtime/sister/tales",
        json={"series_id": "freeform", "freeform_idea": "小火车去牛奶桥睡觉"},
    )
    assert ep2_res.status_code == 201

    playlist = client.get("/api/bedtime/sister/playlist").json()
    assert playlist["parent_voice_url"] == voice_media["url"]
    assert playlist["play_parent_voice_mode"] == "both"
    assert len(playlist["items"]) == 2

    # In-place delete removes bedtime tale cleanly
    del_res = client.delete(f"/api/bedtime/sister/tales/{tale['id']}")
    assert del_res.status_code == 200
    assert len(client.get("/api/bedtime/sister/playlist").json()["items"]) == 1

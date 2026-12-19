import assert from "node:assert/strict";
import test from "node:test";

import {
  appendIdeaChip,
  DRAWING_PALETTE,
  DRAWING_STAMPS,
  DRAWING_STYLES,
  DRAWING_TEMPLATES,
  resolveArtworkStyleBadge,
} from "../src/data/drawingCatalog.ts";
import { bedtimeApi } from "../src/services/bedtimeApi.ts";
import {
  BEDTIME_AMBIENCE_OPTIONS,
  BEDTIME_VOICES,
  computeNextTrackCursor,
} from "../src/services/bedtimeAudio.ts";
import { drawingApi } from "../src/services/drawingApi.ts";
import { floodFillRgba } from "../src/services/drawingFloodFill.ts";
import { storybookApi } from "../src/services/storybookApi.ts";
import { CURATED_NARRATION_VOICES } from "../src/services/storybookUi.ts";

test("drawingCatalog expands to 16 colors, 5 styles, 6 stamps, 15+ templates and preserves custom ideas", () => {
  assert.equal(DRAWING_PALETTE.length, 16);
  assert.equal(DRAWING_STYLES.length, 5);
  assert.equal(DRAWING_STAMPS.length, 6);
  assert.ok(DRAWING_TEMPLATES.length >= 15);
  assert.equal(resolveArtworkStyleBadge("hand-drawn"), "纯手绘原稿");
  assert.equal(resolveArtworkStyleBadge("mock-art:guofeng"), "国风青绿");
  assert.equal(appendIdeaChip("a happy fox", "rainbow"), "a happy fox rainbow");
  assert.equal(appendIdeaChip("a happy fox rainbow", "rainbow"), "a happy fox rainbow");
  assert.equal(appendIdeaChip("", "duck"), "");
});

test("floodFillRgba fills enclosed interior and stops strictly at overlay line-art barriers", () => {
  const w = 5;
  const h = 5;
  const paint = new Uint8ClampedArray(w * h * 4);
  const overlay = new Uint8ClampedArray(w * h * 4);
  // Fill paint with pure white
  for (let i = 0; i < w * h; i += 1) {
    paint[i * 4] = 255;
    paint[i * 4 + 1] = 255;
    paint[i * 4 + 2] = 255;
    paint[i * 4 + 3] = 255;
  }
  // Draw vertical dark ink barrier at x = 2 on overlay layer
  for (let y = 0; y < h; y += 1) {
    const idx = (y * w + 2) * 4;
    overlay[idx] = 40;
    overlay[idx + 1] = 35;
    overlay[idx + 2] = 30;
    overlay[idx + 3] = 255;
  }
  const filled = floodFillRgba(paint, overlay, w, h, 0, 2, { r: 240, g: 120, b: 60, a: 255 }, 20);
  // Left side (columns 0 and 1 across 5 rows) = 10 pixels filled; columns 2..4 untouched
  assert.equal(filled, 10);
  assert.equal(paint[(2 * w + 1) * 4], 240);
  assert.equal(paint[(2 * w + 3) * 4], 255);
  // Filling directly on the barrier pixel changes nothing
  assert.equal(floodFillRgba(paint, overlay, w, h, 2, 2, { r: 0, g: 0, b: 0, a: 255 }, 20), 0);
});

test("storybook, drawing, and bedtime API helpers send expected routes and CSRF header", async () => {
  const calls = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    calls.push({
      url: String(url),
      method: init.method ?? "GET",
      csrf: new Headers(init.headers).get("X-Requested-With"),
      body: init.body ? JSON.parse(String(init.body)) : null,
    });
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };
  try {
    await drawingApi.saveRawSketch("ch/1", { sketchDataUrl: "data:image/png;base64,AAA=", caption: "hi" });
    await drawingApi.generateColoringLineart("ch/1", "rocket");
    await drawingApi.restyleSticker("ch/1", "stk-1", "clay");
    await drawingApi.updateStickerAudio("ch/1", "stk-1", "med_abc");
    await storybookApi.patchStorybook("bk/1", { is_favorite: true });
    await storybookApi.createStorybookSequel("bk/1", { customIdea: "part 2" });
    await bedtimeApi.updateBedtimePreferences("ch/1", { play_parent_voice_mode: "after" });
    await bedtimeApi.deleteBedtimeTale("ch/1", "bed-1");
  } finally {
    globalThis.fetch = origFetch;
  }
  assert.equal(calls.length, 8);
  assert.ok(calls.every((c) => c.csrf === "fetch"));
  assert.equal(calls[0].url, "/api/magic-canvas/save-sketch");
  assert.equal(calls[2].url, "/api/stickers/ch%2F1/stk-1/restyle");
  assert.equal(calls[3].method, "PATCH");
  assert.equal(calls[4].url, "/api/storybooks/bk%2F1");
  assert.equal(calls[5].url, "/api/storybooks/bk%2F1/sequel");
  assert.equal(calls[6].method, "PUT");
  assert.equal(calls[7].method, "DELETE");
});

test("bedtime and storybook voice/ambience/repeat catalogs match W3A spec", () => {
  assert.equal(CURATED_NARRATION_VOICES.length, 4);
  assert.equal(BEDTIME_VOICES.length, 4);
  assert.equal(BEDTIME_AMBIENCE_OPTIONS.length, 5);
  assert.deepEqual(BEDTIME_AMBIENCE_OPTIONS.map((o) => o.id), [
    "musicbox",
    "rain",
    "waves",
    "forest",
    "lullaby",
  ]);
  const items = [{ page_count: 2 }, { page_count: 3 }];
  assert.deepEqual(computeNextTrackCursor(items, 0, 1, true), { itemIndex: 0, pageIndex: 0 });
  assert.deepEqual(computeNextTrackCursor(items, 0, 1, false), { itemIndex: 1, pageIndex: 0 });
});

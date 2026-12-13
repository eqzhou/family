import assert from "node:assert/strict";
import test from "node:test";

import { bedtimeApi } from "../src/services/bedtimeApi.ts";
import {
  buildBedtimePageSegments,
  createBedtimeLullabyPlayer,
  computeNextTrackCursor,
  formatSleepCountdown,
} from "../src/services/bedtimeAudio.ts";

test("bedtimeApi sends encoded GET/POST routes with CSRF header", async () => {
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
    await bedtimeApi.listBedtimeSeries();
    await bedtimeApi.getBedtimePlaylist("ch/2");
    await bedtimeApi.createBedtimeTale("ch/2", {
      series_id: "cloud_whale",
      child_day_memory: "  公园放风筝 ",
      mood: "dreamy",
    });
  } finally {
    globalThis.fetch = origFetch;
  }
  assert.deepEqual(calls, [
    { url: "/api/bedtime/series", method: "GET", csrf: "fetch", body: null },
    { url: "/api/bedtime/ch%2F2/playlist", method: "GET", csrf: "fetch", body: null },
    {
      url: "/api/bedtime/ch%2F2/tales",
      method: "POST",
      csrf: "fetch",
      body: {
        series_id: "cloud_whale",
        child_day_memory: "公园放风筝",
        mood: "dreamy",
        language_mode: "bilingual",
      },
    },
  ]);
});

test("bedtimeAudio builds 0.8x bedtime speech segments, countdown, and multi-book cursors", () => {
  assert.equal(formatSleepCountdown(0), "00:00");
  assert.equal(formatSleepCountdown(65), "01:05");
  assert.equal(formatSleepCountdown(900), "15:00");

  const page = { english_text: "Goodnight little star.", chinese_caption: "晚安小星星。" };
  assert.deepEqual(buildBedtimePageSegments(page, "zh"), [
    { text: "晚安小星星。", lang: "zh-CN", style: "story_zh", speed: 0.8 },
  ]);
  assert.deepEqual(buildBedtimePageSegments(page, "en"), [
    { text: "Goodnight little star.", lang: "en-US", style: "theater_bedtime", speed: 0.8 },
  ]);
  assert.deepEqual(buildBedtimePageSegments(page, "bilingual"), [
    { text: "晚安小星星。", lang: "zh-CN", style: "story_zh", speed: 0.8 },
    { text: "Goodnight little star.", lang: "en-US", style: "theater_bedtime", speed: 0.8 },
  ]);

  const items = [{ page_count: 2 }, { page_count: 3 }];
  assert.deepEqual(computeNextTrackCursor(items, 0, 0), { itemIndex: 0, pageIndex: 1 });
  assert.deepEqual(computeNextTrackCursor(items, 0, 1), { itemIndex: 1, pageIndex: 0 });
  assert.deepEqual(computeNextTrackCursor(items, 1, 2), null);
});

test("restarting ambience cancels the previous track's pending fade", (t) => {
  const original = globalThis.window;
  t.after(() => {
    if (original === undefined) delete globalThis.window;
    else globalThis.window = original;
  });
  const fades = new Map();
  let closed = 0;
  const param = { value: 0.1, setValueAtTime() {}, cancelScheduledValues() {}, exponentialRampToValueAtTime() {} };
  globalThis.window = {
    AudioContext: class {
      currentTime = 0;
      createGain() { return { gain: param, connect() {} }; }
      createOscillator() { return { frequency: param, connect() {}, start() {}, stop() {} }; }
      async close() { closed += 1; }
    },
    setInterval: () => 1,
    clearInterval() {},
    setTimeout(fn) { fades.set(1, fn); return 1; },
    clearTimeout(id) { fades.delete(id); },
  };
  const player = createBedtimeLullabyPlayer();
  player.start("musicbox");
  player.fadeOutAndStop();
  assert.equal(fades.size, 1);
  player.start("musicbox");
  assert.equal(fades.size, 0);
  assert.equal(closed, 1);
  player.stop();
  assert.equal(closed, 2);
});

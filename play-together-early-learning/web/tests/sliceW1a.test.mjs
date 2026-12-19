import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { apiClient } from "../src/services/apiClient.ts";
import {
  BEDTIME_PAGE_PAUSE_MS,
  buildBedtimeIntroSegment,
  buildBedtimeOutroSegment,
  waitBedtimePause,
} from "../src/services/bedtimeAudio.ts";
import { printableApi } from "../src/services/printableApi.ts";
import { formatPrintableCheckinToast } from "../src/services/printableState.ts";

test("printableApi sends difficulty/subject/complete payloads and formats checkin toasts", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init = {}) => {
    calls.push({
      url: String(url),
      method: init.method ?? "GET",
      csrf: new Headers(init.headers).get("X-Requested-With"),
      body: init.body ? JSON.parse(String(init.body)) : null,
    });
    return Response.json({});
  });

  await printableApi.getPrintableWorksheet("ch/1", {
    seed: 7,
    subject: "spatial",
    difficulty: 2,
  });
  await printableApi.completePrintableWorksheet("ch/1", {
    seed: 7,
    worksheetDate: "2026-12-19",
    skillIds: ["bonds_5", "cat"],
  });
  await apiClient.listStorybooks("ch/1");
  await apiClient.listStorybooks("ch/1", "storybook");
  await apiClient.listStorybooks("ch/1", "bedtime");

  assert.deepEqual(calls, [
    {
      url: "/api/printable/ch%2F1?seed=7&subject=spatial&difficulty=2",
      method: "GET",
      csrf: "fetch",
      body: null,
    },
    {
      url: "/api/children/ch%2F1/printable/complete",
      method: "POST",
      csrf: "fetch",
      body: {
        seed: 7,
        worksheet_date: "2026-12-19",
        skill_ids: ["bonds_5", "cat"],
      },
    },
    {
      url: "/api/storybooks/ch%2F1",
      method: "GET",
      csrf: "fetch",
      body: null,
    },
    {
      url: "/api/storybooks/ch%2F1?kind=storybook",
      method: "GET",
      csrf: "fetch",
      body: null,
    },
    {
      url: "/api/storybooks/ch%2F1?kind=bedtime",
      method: "GET",
      csrf: "fetch",
      body: null,
    },
  ]);

  assert.match(
    formatPrintableCheckinToast({ awarded: true, duplicate: false, capped: false, stars_earned: 3 }),
    /\+3/,
  );
  assert.match(
    formatPrintableCheckinToast({ awarded: false, duplicate: true, capped: false, stars_earned: 0 }),
    /已经打过卡/,
  );
  assert.match(
    formatPrintableCheckinToast({ awarded: false, duplicate: false, capped: true, stars_earned: 0 }),
    /已收满/,
  );
});

test("bedtimeAudio exposes 1.5s pause, intro/outro segments, and cancellable wait", async () => {
  assert.equal(BEDTIME_PAGE_PAUSE_MS, 1500);
  assert.deepEqual(
    buildBedtimeIntroSegment({ wind_down_intro_zh: " 调暗灯光 " }),
    { text: "调暗灯光", lang: "zh-CN", style: "story_zh", speed: 0.8 },
  );
  assert.deepEqual(
    buildBedtimeOutroSegment({ goodnight_outro_zh: " 晚安好梦 " }),
    { text: "晚安好梦", lang: "zh-CN", style: "story_zh", speed: 0.8 },
  );
  assert.equal(buildBedtimeIntroSegment({ wind_down_intro_zh: "  " }), null);

  assert.equal(await waitBedtimePause(200, () => true), false);
});

test("studioRegistry marks bedtime_nest, family_moments, and growth_album as exemptTimeLock", () => {
  const webRoot = path.resolve(import.meta.dirname, "..");
  const reg = readFileSync(path.join(webRoot, "src", "routes", "studioRegistry.tsx"), "utf8");
  for (const studio of ["bedtime_nest", "family_moments", "growth_album"]) {
    const block = reg.slice(reg.indexOf(`${studio}:`), reg.indexOf(`${studio}:`) + 160);
    assert.match(block, /exemptTimeLock:\s*true/);
  }
  const printCss = readFileSync(path.join(webRoot, "src", "styles", "print.css"), "utf8");
  assert.match(printCss, /body:has\(\.weekly-print-preview\) #root/);
});

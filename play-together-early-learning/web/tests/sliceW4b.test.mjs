import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  computeBingoProgress,
  computePackingProgress,
  dedupeStringIds,
  formatNextWeekendDate,
  inferOutingCategoryFromTitle,
  isOutingWish,
  mergeTemplateIntoPacking,
} from "../src/services/outingHelpers.ts";
import { parseViewHistoryRoute, STUDIO_CHOICES, toViewHistoryState } from "../src/services/viewHistory.ts";

const WEB_ROOT = path.resolve(import.meta.dirname, "..");

function readWebFile(relPath) {
  return fs.readFileSync(path.join(WEB_ROOT, relPath), "utf8");
}

test("outingHelpers detects outing wishes, infers category, merges packing & dedupes IDs", () => {
  assert.equal(isOutingWish({ title_zh: "周末公园小探险", icon_key: "frog" }), true);
  assert.equal(isOutingWish({ title_zh: "去海洋馆看白鲸", icon_key: "star" }), true);
  assert.equal(isOutingWish({ title_zh: "睡前多听一个故事", icon_key: "studio_storybook" }), false);

  assert.equal(inferOutingCategoryFromTitle("海边玩水消暑"), "water_play");
  assert.equal(inferOutingCategoryFromTitle("去科技馆看机器人"), "museum");
  assert.equal(inferOutingCategoryFromTitle("草坪帐篷露营"), "camping");
  assert.equal(inferOutingCategoryFromTitle("周末逛公园"), "park");

  assert.deepEqual(computeBingoProgress([]), { done: 0, total: 0, pct: 0 });
  assert.deepEqual(
    computeBingoProgress([
      { id: "1", task_zh: "a", hint_zh: "", skill_tag: "", done: true },
      { id: "2", task_zh: "b", hint_zh: "", skill_tag: "", done: false },
    ]),
    { done: 1, total: 2, pct: 50 },
  );
  assert.deepEqual(
    computePackingProgress([{ id: "p1", label_zh: "水壶", essential: true, checked: true }]),
    { checked: 1, total: 1, pct: 100 },
  );

  const merged = mergeTemplateIntoPacking(
    [{ id: "e1", label_zh: "水壶", essential: true, checked: true }],
    {
      id: "t1",
      category: "park",
      title_zh: "公园包",
      items: [
        { id: "i1", label_zh: "水壶", essential: true },
        { id: "i2", label_zh: "野餐垫", essential: true },
      ],
      is_builtin: true,
      created_at: "",
      updated_at: "",
    },
  );
  assert.equal(merged.length, 2);
  assert.equal(merged[0].checked, true);
  assert.equal(merged[1].label_zh, "野餐垫");

  assert.deepEqual(dedupeStringIds([" c1 ", "c2", "c1", ""]), ["c1", "c2"]);
  assert.equal(formatNextWeekendDate(new Date(2026, 11, 16)), "2026-12-19"); // Wed -> Sat
  assert.equal(formatNextWeekendDate(new Date(2026, 11, 19)), "2026-12-19"); // Sat -> today
});

test("viewHistory round-trips weekend_outing safely across users", () => {
  const child = { id: "ch_1", display_name: "姐姐" };
  assert.ok(STUDIO_CHOICES.includes("weekend_outing"));
  const state = toViewHistoryState(
    { kind: "studio", child, studio: "weekend_outing" },
    "usr_1",
    2,
  );
  assert.deepEqual(parseViewHistoryRoute(state, "usr_1", [child]), {
    kind: "studio",
    child,
    studio: "weekend_outing",
  });
  assert.equal(parseViewHistoryRoute(state, "usr_2", [child]), null);
});

test("W4B TS/TSX files contain zero explicit any and stay within 350 lines", () => {
  const files = [
    "src/types/outing.ts",
    "src/services/outingApi.ts",
    "src/services/outingHelpers.ts",
    "src/services/apiClient.ts",
    "src/services/viewHistory.ts",
    "src/data/studioCatalog.ts",
    "src/routes/lazyViews.ts",
    "src/routes/studioRegistry.tsx",
    "src/visualizers/outing/OutingPlaceCard.tsx",
    "src/visualizers/outing/OutingPlaceForm.tsx",
    "src/visualizers/outing/OutingPlanBuilder.tsx",
    "src/visualizers/outing/OutingPlanCard.tsx",
    "src/visualizers/outing/OutingPackingPanel.tsx",
    "src/visualizers/outing/OutingBingoPrint.tsx",
    "src/visualizers/outing/OutingRecapModal.tsx",
    "src/views/WeekendOutingView.tsx",
    "src/views/HomeLandingView.tsx",
    "src/views/ParentConsoleView.tsx",
    "src/views/ChildSubjectHub.tsx",
    "src/views/BedtimeNestView.tsx",
    "src/visualizers/ParentChildCard.tsx",
    "src/visualizers/ParentStarsWishPanel.tsx",
    "src/visualizers/BedtimeComposerCard.tsx",
    "src/App.tsx",
  ];
  for (const rel of files) {
    const content = readWebFile(rel);
    assert.doesNotMatch(content, /:\s*any\b|\bas\s+any\b|<any>/, `Found explicit any in ${rel}`);
    const lines = content.split("\n").length;
    assert.ok(lines <= 350, `File ${rel} exceeds 350 lines (${lines})`);
  }
});

test("W4B UI wires exemptTimeLock, wish jump, bedtime prefill, home & parent entries, and print rules", () => {
  const registry = readWebFile("src/routes/studioRegistry.tsx");
  assert.match(registry, /weekend_outing:\s*\{[\s\S]*?exemptTimeLock:\s*true/);
  assert.match(registry, /day_memory:\s*seedText/);

  const home = readWebFile("src/views/HomeLandingView.tsx");
  assert.match(home, /onOpenWeekendOuting/);
  const parent = readWebFile("src/views/ParentConsoleView.tsx");
  assert.match(parent, /weekend_outing/);
  const wishPanel = readWebFile("src/visualizers/ParentStarsWishPanel.tsx");
  assert.match(wishPanel, /isOutingWish/);
  assert.match(wishPanel, /onOpenOuting/);
  const bedtime = readWebFile("src/views/BedtimeNestView.tsx");
  assert.match(bedtime, /initialCursor\?\.day_memory/);
  const printCss = readWebFile("src/styles/print.css");
  assert.match(printCss, /\.outing-print-preview/);
});

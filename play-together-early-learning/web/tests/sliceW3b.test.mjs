import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { parseViewHistoryRoute } from "../src/services/viewHistory.ts";

const WEB_ROOT = path.resolve(import.meta.dirname, "..");

function readWebFile(relPath) {
  return fs.readFileSync(path.join(WEB_ROOT, relPath), "utf8");
}

test("viewHistory preserves weakOnly flag on printable route", () => {
  const children = [{ id: "ch_1", display_name: "朵朵" }];
  const route = parseViewHistoryRoute(
    { userId: "usr_1", familyRoute: { kind: "printable", childId: "ch_1", weakOnly: true } },
    "usr_1",
    children,
  );
  assert.deepEqual(route, { kind: "printable", childId: "ch_1", weakOnly: true });

  const plain = parseViewHistoryRoute(
    { userId: "usr_1", familyRoute: { kind: "printable", childId: "ch_1" } },
    "usr_1",
    children,
  );
  assert.deepEqual(plain, { kind: "printable", childId: "ch_1" });
});

test("BodyGrowthChart shows honest personal-trend disclaimer and zero fabricated reference bands", () => {
  const src = readWebFile("src/visualizers/growth/BodyGrowthChart.tsx");
  assert.match(src, /未内置本地权威儿保医学参考带/);
  assert.doesNotMatch(src, /P3|P50|P97|percentileBand|whoCurve/i);
});

test("All W3B TS/TSX files avoid explicit any types", () => {
  const files = [
    "src/types/companion.ts",
    "src/services/companionApi.ts",
    "src/services/imageCompress.ts",
    "src/services/growthApi.ts",
    "src/services/printableApi.ts",
    "src/visualizers/growth/BodyGrowthChart.tsx",
    "src/visualizers/growth/GrowthYearReviewModal.tsx",
    "src/visualizers/growth/GrowthPrintPreview.tsx",
    "src/visualizers/growth/GrowthLightboxModal.tsx",
    "src/visualizers/growth/GrowthTimelineItem.tsx",
    "src/visualizers/GrowthMilestoneComposer.tsx",
    "src/views/GrowthAlbumView.tsx",
    "src/visualizers/family/familyMeta.ts",
    "src/visualizers/family/FamilyHistoryWall.tsx",
    "src/visualizers/family/FamilyBatchCheckinModal.tsx",
    "src/visualizers/family/FamilyHabitManageCard.tsx",
    "src/visualizers/family/FamilyHabitCard.tsx",
    "src/visualizers/FamilyHabitComposer.tsx",
    "src/views/FamilyMomentsView.tsx",
    "src/visualizers/ChildProfileEditor.tsx",
    "src/visualizers/ParentStageProgressCard.tsx",
    "src/visualizers/ParentMasteryPanel.tsx",
    "src/visualizers/ParentChildCard.tsx",
    "src/views/ParentConsoleView.tsx",
    "src/views/ChildSubjectHub.tsx",
    "src/views/PrintableWorksheet.tsx",
  ];
  for (const rel of files) {
    const content = readWebFile(rel);
    assert.doesNotMatch(content, /:\s*any\b|\bas\s+any\b|<any>/, `Found explicit any in ${rel}`);
  }
});

test("ChildSubjectHub filters hidden_studios and GrowthPrintPreview prevents card splits", () => {
  const hub = readWebFile("src/views/ChildSubjectHub.tsx");
  assert.match(hub, /child\.hidden_studios/);
  const printCss = readWebFile("src/styles/print.css");
  assert.match(printCss, /\.growth-print-card\s*\{\s*break-inside:\s*avoid/);
});

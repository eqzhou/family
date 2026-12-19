import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  appendPlacement,
  clampCoordX,
  clampCoordY,
  clampStickerScale,
  isStarJarSkinId,
  movePlacement,
  pointerToBoardPct,
  removePlacement,
  scalePlacement,
} from "../src/services/stickerBoardMath.ts";
import { parseViewHistoryRoute, toViewHistoryState } from "../src/services/viewHistory.ts";

const WEB_ROOT = path.resolve(import.meta.dirname, "..");

function readWebFile(relPath) {
  return fs.readFileSync(path.join(WEB_ROOT, relPath), "utf8");
}

test("viewHistory round-trips sticker_album and co_play safely across users", () => {
  const child = { id: "ch_1", display_name: "朵朵" };
  const albumState = toViewHistoryState({ kind: "sticker_album", child }, "usr_1", 2);
  assert.deepEqual(parseViewHistoryRoute(albumState, "usr_1", [child]), {
    kind: "sticker_album",
    child,
  });
  assert.equal(parseViewHistoryRoute(albumState, "usr_2", [child]), null);
  assert.equal(parseViewHistoryRoute(albumState, "usr_1", []), null);

  const coPlayState = toViewHistoryState({ kind: "co_play" }, "usr_1", 1);
  assert.deepEqual(parseViewHistoryRoute(coPlayState, "usr_1", [child]), { kind: "co_play" });
  assert.equal(parseViewHistoryRoute(coPlayState, "usr_2", [child]), null);
});

test("stickerBoardMath clamps touch drag coords, scale, and placement edits", () => {
  assert.equal(clampCoordX(-10), 4);
  assert.equal(clampCoordX(150), 96);
  assert.equal(clampCoordX(Number.NaN), 50);
  assert.equal(clampCoordY(0), 6);
  assert.equal(clampCoordY(99), 94);
  assert.equal(clampStickerScale(0.2), 0.7);
  assert.equal(clampStickerScale(2.5), 1.6);
  assert.equal(isStarJarSkinId("galaxy"), true);
  assert.equal(isStarJarSkinId("gold"), false);

  assert.deepEqual(
    pointerToBoardPct(150, 20, { left: 100, top: 0, width: 200, height: 100 }),
    { xPct: 25, yPct: 20 },
  );
  assert.deepEqual(
    pointerToBoardPct(10, 10, { left: 0, top: 0, width: 0, height: 0 }),
    { xPct: 50, yPct: 50 },
  );

  const added = appendPlacement([], "first_star", "sky", 50, 50);
  assert.equal(added.length, 1);
  const id = added[0].id;
  const moved = movePlacement(added, id, 120, -5);
  assert.equal(moved[0].x_pct, 96);
  assert.equal(moved[0].y_pct, 6);
  const scaled = scalePlacement(moved, id, 0.8);
  assert.equal(scaled[0].scale, 1.6);
  assert.equal(removePlacement(scaled, id).length, 0);
});

test("W4A TS/TSX files contain zero explicit any and stay within 350 lines", () => {
  const files = [
    "src/types/w4a.ts",
    "src/types/api.ts",
    "src/types/auth.ts",
    "src/services/w4aApi.ts",
    "src/services/stickerBoardMath.ts",
    "src/services/viewHistory.ts",
    "src/services/apiClient.ts",
    "src/routes/lazyViews.ts",
    "src/visualizers/StarJarGraphic.tsx",
    "src/visualizers/StarJarModal.tsx",
    "src/visualizers/DailyAdventureCard.tsx",
    "src/visualizers/ChildModeToggleButton.tsx",
    "src/visualizers/ParentPinGateModal.tsx",
    "src/visualizers/ParentPinSettingsCard.tsx",
    "src/visualizers/AccountSecurityPanel.tsx",
    "src/visualizers/stickers/StickerSceneBoard.tsx",
    "src/visualizers/stickers/StickerBadgeTray.tsx",
    "src/visualizers/stickers/StarJarSkinPicker.tsx",
    "src/visualizers/coplay/CoPlayQuizPanel.tsx",
    "src/visualizers/coplay/FamilySharedWishPanel.tsx",
    "src/views/StickerAlbumView.tsx",
    "src/views/SiblingCoPlayView.tsx",
    "src/views/ChildSubjectHub.tsx",
    "src/views/HomeLandingView.tsx",
    "src/views/ParentConsoleView.tsx",
    "src/App.tsx",
  ];
  for (const rel of files) {
    const content = readWebFile(rel);
    assert.doesNotMatch(content, /:\s*any\b|\bas\s+any\b|<any>/, `Found explicit any in ${rel}`);
    const lines = content.split("\n").length;
    assert.ok(lines <= 350, `File ${rel} exceeds 350 lines (${lines})`);
  }
});

test("W4A UI wires daily plan, PIN guard, jar skin display, touch drag, and >=2 sibling co-play", () => {
  const home = readWebFile("src/views/HomeLandingView.tsx");
  assert.match(home, /boot\.children\.length\s*>=\s*2/);
  const hub = readWebFile("src/views/ChildSubjectHub.tsx");
  assert.match(hub, /DailyAdventureCard/);
  assert.match(hub, /ChildModeToggleControl/);
  const jar = readWebFile("src/visualizers/StarJarModal.tsx");
  assert.match(jar, /StarJarGraphic[^>]*skin=\{activeSkin\}/);
  const board = readWebFile("src/visualizers/stickers/StickerSceneBoard.tsx");
  assert.match(board, /onPointerDown/);
  assert.match(board, /touchAction:\s*"none"/);
});

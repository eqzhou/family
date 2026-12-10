import assert from "node:assert/strict";
import { test } from "node:test";
import { STORYBOOK_PROTAGONISTS } from "../src/data/storybookTemplates.ts";
import { setCurrentUserId } from "../src/services/userScope.ts";
import {
  clearForestTheaterCompleted,
  readCompletedShows,
  writeCompletedShows,
} from "../src/services/theaterStorage.ts";
import {
  clearStorybookDraft,
  clearSubmittedDraft,
  getStorybookDraft,
  hasStorybookDraft,
  updateStorybookDraft,
} from "../src/services/storybookDraft.ts";

function makeMemoryStorage(map) {
  return {
    get length() {
      return map.size;
    },
    key: (idx) => Array.from(map.keys())[idx] ?? null,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, value),
    removeItem: (key) => map.delete(key),
  };
}

const entries = new Map();
const localEntries = new Map();
const sessionStorage = makeMemoryStorage(entries);
const localStorage = makeMemoryStorage(localEntries);
globalThis.window = { sessionStorage, localStorage };

test("drafts are namespaced by userId and isolated across users", () => {
  setCurrentUserId("usr_alpha");
  const patch = { customIdea: "小兔子送月饼", protagonist: STORYBOOK_PROTAGONISTS[1].id };
  assert.ok(updateStorybookDraft("sister", patch));
  assert.ok(entries.has("family.storybook.draft.v1.usr_alpha.sister"));
  assert.equal(getStorybookDraft("sister").customIdea, patch.customIdea);
  setCurrentUserId("usr_beta");
  assert.equal(getStorybookDraft("sister").customIdea, "");
  assert.ok(!entries.has("family.storybook.draft.v1.usr_beta.sister"));
  assert.ok(updateStorybookDraft("sister", { customIdea: "小兔子的第二版" }));
  assert.ok(entries.has("family.storybook.draft.v1.usr_beta.sister"));
  assert.equal(getStorybookDraft("sister").customIdea, "小兔子的第二版");
});

test("a delayed completion only clears the submitted version of a draft", () => {
  setCurrentUserId("usr_alpha");
  updateStorybookDraft("retry", { customIdea: "最初的故事" });
  const submitted = getStorybookDraft("retry");
  updateStorybookDraft("retry", { customIdea: "重新编辑的故事" });
  clearSubmittedDraft("retry", submitted);
  assert.equal(getStorybookDraft("retry").customIdea, "重新编辑的故事");
  clearSubmittedDraft("retry", getStorybookDraft("retry"));
  assert.equal(hasStorybookDraft(getStorybookDraft("retry")), false);
  assert.equal(entries.has("family.storybook.draft.v1.usr_alpha.retry"), false);
});

test("corrupt storage and a denied write still allow editing in the tab", (t) => {
  setCurrentUserId("usr_alpha");
  entries.set("family.storybook.draft.v1.usr_alpha.damaged", "{");
  assert.equal(hasStorybookDraft(getStorybookDraft("damaged")), false);
  t.mock.method(sessionStorage, "setItem", () => { throw new Error("unavailable"); });
  assert.equal(updateStorybookDraft("damaged", { customIdea: "留在当前页面" }), false);
  assert.equal(getStorybookDraft("damaged").customIdea, "留在当前页面");
});

test("logout cleanup removes all keys for current user without touching other users", () => {
  setCurrentUserId("usr_alpha");
  updateStorybookDraft("child_1", { customIdea: "A1" });
  updateStorybookDraft("child_2", { customIdea: "A2" });
  writeCompletedShows("usr_alpha", "child_1", ["show_1"]);
  writeCompletedShows("usr_alpha", "child_2", ["show_2"]);
  writeCompletedShows("usr_alpha", "child_3", ["show_3"]);

  setCurrentUserId("usr_beta");
  updateStorybookDraft("child_1", { customIdea: "B1" });
  writeCompletedShows("usr_beta", "child_1", ["show_b"]);

  setCurrentUserId("usr_alpha");
  clearStorybookDraft();
  clearForestTheaterCompleted();

  assert.equal(getStorybookDraft("child_1").customIdea, "");
  assert.equal(getStorybookDraft("child_2").customIdea, "");
  assert.deepEqual(readCompletedShows("usr_alpha", "child_1"), []);
  assert.deepEqual(readCompletedShows("usr_alpha", "child_2"), []);
  assert.deepEqual(readCompletedShows("usr_alpha", "child_3"), []);

  setCurrentUserId("usr_beta");
  assert.equal(getStorybookDraft("child_1").customIdea, "B1");
  assert.deepEqual(readCompletedShows("usr_beta", "child_1"), ["show_b"]);
});

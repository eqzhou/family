import assert from "node:assert/strict";
import { test } from "node:test";
import { STORYBOOK_PROTAGONISTS } from "../src/data/storybookTemplates.ts";
import {
  clearSubmittedDraft, getStorybookDraft, hasStorybookDraft, updateStorybookDraft,
} from "../src/services/storybookDraft.ts";

const entries = new Map();
const sessionStorage = {
  getItem: (key) => entries.get(key) ?? null,
  setItem: (key, value) => entries.set(key, value),
  removeItem: (key) => entries.delete(key),
};
globalThis.window = { sessionStorage };

test("reload restores a child's idea and template, independently of a sibling", async () => {
  const patch = { customIdea: "小兔子送月饼", protagonist: STORYBOOK_PROTAGONISTS[1].id };
  assert.ok(updateStorybookDraft("sister", patch));
  const reloaded = await import("../src/services/storybookDraft.ts?reload");
  assert.deepEqual(reloaded.getStorybookDraft("sister"), getStorybookDraft("sister"));
  assert.equal(reloaded.getStorybookDraft("sister").customIdea, patch.customIdea);
  assert.equal(hasStorybookDraft(reloaded.getStorybookDraft("brother")), false);
});

test("a delayed completion only clears the submitted version of a draft", () => {
  updateStorybookDraft("retry", { customIdea: "最初的故事" });
  const submitted = getStorybookDraft("retry");
  updateStorybookDraft("retry", { customIdea: "重新编辑的故事" });
  clearSubmittedDraft("retry", submitted);
  assert.equal(getStorybookDraft("retry").customIdea, "重新编辑的故事");
  clearSubmittedDraft("retry", getStorybookDraft("retry"));
  assert.equal(hasStorybookDraft(getStorybookDraft("retry")), false);
  assert.equal(entries.has("family.storybook.draft.v1.retry"), false);
});

test("corrupt storage and a denied write still allow editing in the tab", (t) => {
  entries.set("family.storybook.draft.v1.damaged", "{");
  assert.equal(hasStorybookDraft(getStorybookDraft("damaged")), false);
  t.mock.method(sessionStorage, "setItem", () => { throw new Error("unavailable"); });
  assert.equal(updateStorybookDraft("damaged", { customIdea: "留在当前页面" }), false);
  assert.equal(getStorybookDraft("damaged").customIdea, "留在当前页面");
});

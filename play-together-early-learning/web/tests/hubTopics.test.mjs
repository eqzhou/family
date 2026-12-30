import assert from "node:assert/strict";
import test from "node:test";
import { hubTopics, studioTopic } from "../src/services/hubTopics.ts";
import { STUDIO_CHOICES } from "../src/services/viewHistory.ts";

const child = { mode: "explorer", age_years: 5 };
const cards = model => [...model.featuredIds, ...model.groupRows.flatMap(row => row.ids)];

test("each visible card appears in exactly one topic for each age and mode", () => {
  for (const mode of ["director", "explorer"]) {
    for (const age_years of [3, 4.5, 6]) {
      for (const expanded of [false, true]) {
        const profile = { mode, age_years, hidden_studios: ["math_lab", "storybook"] };
        const all = hubTopics(profile, "all", expanded);
        const collected = all.topics.flatMap(({ id }) => cards(hubTopics(profile, id, expanded)));
        assert.deepEqual(collected.sort(), cards(all).sort());
        assert.equal(collected.length, new Set(collected).size);
        assert.ok(collected.every(id => !profile.hidden_studios.includes(id)));
      }
    }
  }
});

test("toddlers can still find advanced math when the primary card is hidden", () => {
  const profile = { ...child, age_years: 4.5, hidden_studios: ["toddler_play", "math"] };
  const basic = hubTopics(profile, "math", false);
  assert.equal(basic.hasAdvanced, true);
  assert.deepEqual(cards(basic), []);
  assert.deepEqual(cards(hubTopics(profile, "math", true)), ["spatial_time", "math_lab"]);
  assert.equal(hubTopics(profile, "stories", true).hasAdvanced, false);
  assert.deepEqual(cards(hubTopics(profile, "english", false)), ["toddler_english", "vocab_wall"]);
});

test("unavailable selections fall back to all and no hidden category is advertised", () => {
  const hidden_studios = STUDIO_CHOICES.filter(id => studioTopic[id] === "stories");
  const model = hubTopics({ ...child, hidden_studios }, "stories", false);
  assert.equal(model.selected, "all");
  assert.ok(model.topics.every(topic => topic.id !== "stories"));
  assert.ok(cards(model).includes("family_moments"));
  const empty = hubTopics({ ...child, hidden_studios: STUDIO_CHOICES }, "all", true);
  assert.equal(empty.empty, true);
  assert.deepEqual(empty.topics, []);
  assert.deepEqual(cards(empty), []);
});

test("partial groups do not advertise hidden activities in their headings", () => {
  const hidden_studios = ["storybook", "bedtime_nest", "drawing_book", "growth_album"];
  const { groupRows } = hubTopics({ ...child, hidden_studios }, "all", false);
  assert.equal(groupRows.find(row => row.ids.includes("vocab_wall")).heading, "");
  assert.equal(groupRows.find(row => row.ids.includes("weekend_outing")).heading, "");
  assert.ok(groupRows.some(row => row.heading === "分科学习"));
});

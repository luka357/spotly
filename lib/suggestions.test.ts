// Tests for lib/suggestions.ts. Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { suggestionsFor } from "./suggestions.ts";

const at = (h: number, m = 0) => h * 60 + m;
const friday = 5;

test("no rain chip when it isn't raining; a rain chip when it is", () => {
  const dry = suggestionsFor({ minutes: at(14), dayIndex: friday, weather: { kind: "cloudy", temperature: 12, isDay: true } });
  assert.ok(!dry.some((c) => /rain/i.test(c)));
  const wet = suggestionsFor({ minutes: at(14), dayIndex: friday, weather: { kind: "rain", temperature: 12, isDay: true } });
  assert.equal(wet[0], "Rainy day, somewhere cozy");
});

test("the time of day changes the chips; always five, no repeats", () => {
  const night = suggestionsFor({ minutes: at(2), dayIndex: friday, weather: null });
  assert.ok(night.includes("Still open, late drinks"));
  assert.ok(!night.includes("Quiet spot to work"));
  const morning = suggestionsFor({ minutes: at(8), dayIndex: friday, weather: null });
  assert.equal(morning[0], "Coffee to start the day");
  for (const chips of [night, morning]) {
    assert.equal(chips.length, 5);
    assert.equal(new Set(chips).size, 5);
  }
});

test("sunny and warm in the day: a terrace; weekend afternoon: a park walk", () => {
  const chips = suggestionsFor({ minutes: at(13), dayIndex: 6, weather: { kind: "clear", temperature: 24, isDay: true } });
  assert.equal(chips[0], "Sunny terrace outside");
  assert.ok(chips.includes("Weekend walk in a park"));
});

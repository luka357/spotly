// Tests for lib/sky.ts. Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { dayPart } from "./sky.ts";

test("day parts follow the real sunrise and sunset", () => {
  const rise = 7 * 60 + 31; // 07:31
  const set = 17 * 60 + 40; // 17:40
  assert.equal(dayPart(6 * 60, rise, set), "night");
  assert.equal(dayPart(8 * 60, rise, set), "morning");
  assert.equal(dayPart(12 * 60, rise, set), "day");
  assert.equal(dayPart(17 * 60, rise, set), "sunset");
  assert.equal(dayPart(17 * 60 + 50, rise, set), "sunset"); // dusk
  assert.equal(dayPart(18 * 60 + 30, rise, set), "night");
});

test("without sunrise/sunset: rough fixed hours", () => {
  assert.equal(dayPart(3 * 60, null, null), "night");
  assert.equal(dayPart(13 * 60, null, null), "day");
  assert.equal(dayPart(17 * 60, null, null), "sunset");
});

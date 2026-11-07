// Tests for the changeable-options chips (lib/refine.ts). Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { refineChips } from "./refine.ts";
import { makePlace } from "./test-places.ts";

test("chips: what Spotly understood first (removable), then only what the place doesn't have yet", () => {
  const calmCafe = makePlace("cafe", { kind: "cafe", vibe: "calm", priceLevel: "40–60 ₾" });
  const chips = refineChips({ area: "Vake", lowBudget: true }, calmCafe, "ვაკეში იაფი ყავა");
  assert.deepEqual(chips.map((c) => [c.kind, c.label]), [
    ["remove", "ვაკე"],
    ["remove", "იაფი"],
    ["add", "საჭმელი"],
    ["add", "უფრო ცოცხალი"],
    ["add", "ხედით"],
  ]);
  assert.equal(chips[0].message, "უბანს მნიშვნელობა არ აქვს");
});

test("chips in English; nothing offered that the place already has; at most 5", () => {
  const rooftop = makePlace("bar", { kind: "bar", vibe: "lively", view: true, category: "Restaurant" });
  const chips = refineChips({ wantsView: true }, rooftop, "Somewhere with a view");
  assert.deepEqual(chips.map((c) => c.label), ["View", "Calmer"]);
  assert.equal(chips.find((c) => c.label === "Calmer")?.message, "Somewhere calmer");

  const lots = refineChips({ area: "Vera", lowBudget: true, wantsFood: true, wantsView: true, setting: "indoor" }, makePlace("x", { vibe: "calm" }), "");
  assert.equal(lots.length, 5);
});

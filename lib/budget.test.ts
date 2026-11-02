import { test } from "node:test";
import assert from "node:assert/strict";
import { getBudget, levelFor, parsePriceLevel, priceText } from "./budget.ts";
import { makePlace } from "./test-places.ts";

test("parsePriceLevel reads Google's price texts", () => {
  assert.deepEqual(parsePriceLevel("10–20 ₾"), { min: 10, max: 20 });
  assert.deepEqual(parsePriceLevel("100 ₾+"), { min: 100, max: null });
  assert.deepEqual(parsePriceLevel("100+ ₾"), { min: 100, max: null });
  assert.equal(parsePriceLevel("cheap"), null);
});

test("levelFor uses the middle of the range (20–50 ₾ is not expensive)", () => {
  assert.equal(levelFor({ min: 0, max: 0 }), "free");
  assert.equal(levelFor({ min: 10, max: 20 }), "cheap");
  assert.equal(levelFor({ min: 20, max: 50 }), "mid");
  assert.equal(levelFor({ min: 30, max: 80 }), "mid");
  assert.equal(levelFor({ min: 100, max: null }), "pricey");
});

test("getBudget: Google price, budget.json entry, or nothing", () => {
  assert.equal(getBudget(makePlace("x", { priceLevel: "10–20 ₾" }))?.source, "google");
  const garden = getBudget(makePlace("national-botanical-garden", { priceLevel: null }));
  assert.equal(garden?.source, "reviews");
  assert.equal(garden?.level, "cheap");
  assert.equal(getBudget(makePlace("unknown-place", { priceLevel: null })), null);
});

test("priceText says per person, or for two on a date", () => {
  const budget = { level: "cheap" as const, perPerson: { min: 10, max: 20 }, note: null, source: "google" as const };
  assert.equal(priceText(budget), "~10–20 ₾ per person");
  assert.equal(priceText(budget, true), "~20–40 ₾ for two");
  assert.equal(priceText({ ...budget, perPerson: { min: 100, max: null } }, true), "~200+ ₾ for two");
  assert.equal(priceText({ ...budget, level: "free", perPerson: { min: 0, max: 0 } }), "Free");
  assert.equal(priceText({ ...budget, perPerson: null }), "Budget-friendly");
});

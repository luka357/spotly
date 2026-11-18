import assert from "node:assert/strict";
import test from "node:test";
import { getBenefits } from "./benefits.ts";
import { places, type Place } from "./places.ts";

const place = (extra: Partial<Place>): Place => ({ ...places[0], amenities: [], offers: undefined, outlets: undefined, ...extra });

test("benefits come only from existing data, in the order Wi-Fi, Sockets, Food", () => {
  assert.deepEqual(getBenefits(place({ amenities: ["free wi-fi"], outlets: "yes", offers: ["coffee", "food"] })), ["Wi-Fi", "Sockets", "Food"]);
  assert.deepEqual(getBenefits(place({ amenities: ["wifi"] })), ["Wi-Fi"]);
  assert.deepEqual(getBenefits(place({ amenities: ["free Wi-Fi"] })), ["Wi-Fi"]);
});

test("unknown or no sockets, and a place with nothing, show no benefit", () => {
  assert.deepEqual(getBenefits(place({ outlets: "unknown" })), []);
  assert.deepEqual(getBenefits(place({ outlets: "no" })), []);
  assert.deepEqual(getBenefits(place({ amenities: ["late-night food", "outdoor seating"] })), []); // food only from offers
});

test("the real data: 3 places with sockets, at most 3 labels each", () => {
  assert.deepEqual(places.filter((p) => getBenefits(p).includes("Sockets")).map((p) => p.id).sort(), ["cafe-stamba", "caffeine-by-workin", "coffee-lab-kazbegi"]);
  assert.ok(places.every((p) => getBenefits(p).length <= 3));
});

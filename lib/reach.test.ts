import assert from "node:assert/strict";
import test from "node:test";
import { widenedKm, withinReach, type Reach } from "./reach.ts";
import type { RankedPlace } from "./rules.ts";
import { makePlace } from "./test-places.ts";

// Tests stand on Freedom Square. 0.009° of latitude ≈ 1 km north.
const FREEDOM_SQUARE = { lat: 41.6934, lng: 44.8015 };
const kmNorth = (id: string, km: number): RankedPlace => ({
  place: makePlace(id, { lat: FREEDOM_SQUARE.lat + km * 0.009, lng: FREEDOM_SQUARE.lng }),
  score: 0, reasons: [], warnings: [], openStatus: null,
});
const onFoot: Reach = { from: FREEDOM_SQUARE, transport: "foot" }; // 1.5 km
const ids = (list: RankedPlace[]) => list.map((r) => r.place.id);

test("a place beyond the limit is removed, the order stays", () => {
  assert.deepEqual(ids(withinReach([kmNorth("far", 2.7), kmNorth("near", 0.5), kmNorth("also-near", 1.2)], onFoot)), ["near", "also-near"]);
});

test("nothing within the limit: ×1.5 first, then ×2, then the closest one", () => {
  // on foot: 1.5 km → 2.25 km → 3 km → closest
  assert.deepEqual(ids(withinReach([kmNorth("5km", 5), kmNorth("1.8km", 1.8)], onFoot)), ["1.8km"]);
  assert.deepEqual(ids(withinReach([kmNorth("5km", 5), kmNorth("2.7km", 2.7)], onFoot)), ["2.7km"]);
  assert.deepEqual(ids(withinReach([kmNorth("8km", 8), kmNorth("5km", 5)], onFoot)), ["5km"]);
});

test("no location: no distance filter at all", () => {
  const all = [kmNorth("far", 50), kmNorth("near", 0.5)];
  assert.equal(withinReach(all, null), all);
  assert.equal(withinReach(all, undefined), all);
});

test("Skip uses the taxi distance (7 km)", () => {
  assert.deepEqual(ids(withinReach([kmNorth("5km", 5), kmNorth("8km", 8)], { from: FREEDOM_SQUARE, transport: null })), ["5km"]);
});

test("widenedKm: the distance to show only when the place is beyond the limit", () => {
  assert.equal(widenedKm(kmNorth("near", 1).place, onFoot), null);
  assert.equal(widenedKm(kmNorth("far", 2.1).place, onFoot), 2.1);
  assert.equal(widenedKm(kmNorth("far", 2.1).place, null), null);
});

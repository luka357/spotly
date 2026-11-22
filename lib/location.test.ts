import assert from "node:assert/strict";
import test from "node:test";
import { START_AREAS, isInTbilisi, readFrom } from "./location.ts";

test("the 6 area points are all in Tbilisi and have different ids", () => {
  assert.equal(START_AREAS.length, 6);
  assert.equal(new Set(START_AREAS.map((a) => a.id)).size, 6);
  for (const area of START_AREAS) assert.ok(isInTbilisi(area), area.id);
});

test("a point more than 25 km from the centre is not used", () => {
  assert.equal(isInTbilisi({ lat: 41.6934, lng: 44.8015 }), true); // Freedom Square
  assert.equal(isInTbilisi({ lat: 41.8424, lng: 44.7206 }), true); // Tbilisi Sea area, ~18 km
  assert.equal(isInTbilisi({ lat: 42.2679, lng: 42.7181 }), false); // Kutaisi
});

test("only a real point in Tbilisi comes in from the browser", () => {
  assert.deepEqual(readFrom({ lat: 41.7, lng: 44.8 }), { lat: 41.7, lng: 44.8 });
  assert.deepEqual(readFrom({ lat: 41.7, lng: 44.8, name: "extra" }), { lat: 41.7, lng: 44.8 }); // extras dropped
  assert.equal(readFrom({ lat: "41.7", lng: 44.8 }), null);
  assert.equal(readFrom({ lat: NaN, lng: 44.8 }), null);
  assert.equal(readFrom({ lat: 51.5, lng: -0.12 }), null); // London
  assert.equal(readFrom(null), null);
  assert.equal(readFrom(undefined), null);
  assert.equal(readFrom("41.7,44.8"), null);
});

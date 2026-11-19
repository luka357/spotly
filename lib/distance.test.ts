import assert from "node:assert/strict";
import test from "node:test";
import { distanceKm } from "./distance.ts";
import { getPlace } from "./places.ts";

const at = (id: string) => {
  const place = getPlace(id);
  assert.ok(place, `no place ${id}`);
  return place;
};

// The "real" distances come from the Vincenty formula on the WGS84 shape of the Earth (what GPS and map tools
// use), measured once on 2026-11-19. Haversine may be off by up to 2%.
const PAIRS = [
  { from: "fabrika", to: "dedaena-bar", km: 0.94 }, // short: across the river, near Dry Bridge
  { from: "rike-park", to: "vake-park", km: 5.377 }, // medium: Old Town to Vake
  { from: "tbilisi-sea", to: "turtle-lake-view", km: 9.101 }, // long: across the city
];

test("distanceKm matches the real distance of 3 known pairs within 2%", () => {
  for (const { from, to, km } of PAIRS) {
    const got = distanceKm(at(from), at(to));
    assert.ok(Math.abs(got - km) / km < 0.02, `${from} → ${to}: got ${got.toFixed(3)} km, expected about ${km} km`);
  }
});

test("the same point is 0 km away", () => {
  assert.equal(distanceKm(at("fabrika"), at("fabrika")), 0);
  assert.equal(distanceKm({ lat: 41.6934, lng: 44.8015 }, { lat: 41.6934, lng: 44.8015 }), 0);
});

test("the order of the two points doesn't matter", () => {
  for (const { from, to } of PAIRS) {
    assert.equal(distanceKm(at(from), at(to)), distanceKm(at(to), at(from)));
  }
});

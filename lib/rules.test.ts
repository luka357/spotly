// Tests for lib/rules.ts. Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { areaOf } from "./areas.ts";
import { ALLOWED_OCCASIONS, finalOccasions, KINDS, OCCASION_OVERRIDES, OCCASIONS, occasionScore, SCORE_OVERRIDES } from "./occasions.ts";
import { places } from "./places.ts";
import { BANDS_PER_LIMIT, bestForOccasion, compareTies, distanceBandKm, isEvening, MIN_REVIEWS_FOR_RATING, rankPlaces, type WeatherNow } from "./rules.ts";
import { withinReach } from "./reach.ts";
import type { Transport } from "./transport.ts";
import type { Place } from "./places.ts";
import { makePlace } from "./test-places.ts";
import realPlacesJson from "../data/places.json" with { type: "json" };

const realPlaces = realPlacesJson as unknown as Place[];

const afternoon = new Date("2026-11-06T15:00+04:00"); // Friday 15:00 in Tbilisi
const evening = new Date("2026-11-06T20:00+04:00");
const clear: WeatherNow = { isRaining: false, isWindy: false, isSunnyAndWarm: false, rainedInLast48h: false };
const ids = (results: { place: Place }[]) => results.map((r) => r.place.id);

test("rain drops outdoor-only places, keeps indoor and both", () => {
  const places = [
    makePlace("park", { setting: "outdoor" }),
    makePlace("cafe", { setting: "indoor" }),
    makePlace("terrace", { setting: "both" }),
  ];
  const result = rankPlaces(places, {}, { now: afternoon, weather: { ...clear, isRaining: true } });
  assert.deepEqual(ids(result).sort(), ["cafe", "terrace"]);
});

test("strong wind also drops outdoor-only places", () => {
  const result = rankPlaces([makePlace("park", { setting: "outdoor" })], {}, {
    now: afternoon,
    weather: { ...clear, isWindy: true },
  });
  assert.equal(result.length, 0);
});

test("strict hours: closed, unknown hours and closing within the hour are all dropped", () => {
  const every = (h: string) => ({ mon: h, tue: h, wed: h, thu: h, fri: h, sat: h, sun: h });
  const places = [
    makePlace("night-bar", { hours: every("19:00–02:00") }),
    makePlace("unknown-hours", { hours: null }),
    makePlace("closes-15-30", { hours: every("09:00–15:30") }),
    makePlace("closes-17-00", { hours: every("09:00–17:00") }),
  ];
  // Friday 15:00: night bar closed, unknown skipped, 15:30 closes in 30 min, 17:00 still has 2 hours
  assert.deepEqual(ids(rankPlaces(places, {}, { now: afternoon })), ["closes-17-00"]);
  // 01:30 at night: the bar (open till 02:00) closes in 30 min → skipped too
  assert.deepEqual(ids(rankPlaces(places, {}, { now: new Date("2026-11-07T01:30+04:00") })), []);
});

test("occasion filter: asking for work keeps only work places", () => {
  const places = [
    makePlace("cowork-cafe", { occasions: ["work", "relax"] }),
    makePlace("billiards", { occasions: ["fun", "friends"] }),
  ];
  assert.deepEqual(ids(rankPlaces(places, { occasion: "work" }, { now: afternoon })), ["cowork-cafe"]);
});

test("indoor/outdoor wish: 'both' fits either", () => {
  const places = [
    makePlace("park", { setting: "outdoor" }),
    makePlace("cafe", { setting: "indoor" }),
    makePlace("terrace", { setting: "both" }),
  ];
  assert.deepEqual(ids(rankPlaces(places, { setting: "indoor" }, { now: afternoon })).sort(), ["cafe", "terrace"]);
  assert.deepEqual(ids(rankPlaces(places, { setting: "outdoor" }, { now: afternoon })).sort(), ["park", "terrace"]);
});

test("Show another: already shown places are skipped", () => {
  const places = [makePlace("a"), makePlace("b")];
  assert.deepEqual(ids(rankPlaces(places, { excludeIds: ["a"] }, { now: afternoon })), ["b"]);
});

test("matching vibe and view rank higher, with reasons", () => {
  const places = [
    makePlace("lively-bar", { vibe: "lively" }),
    makePlace("calm-view", { vibe: "calm", view: true }),
  ];
  const [first, second] = rankPlaces(places, { vibe: "calm", wantsView: true }, { now: afternoon });
  assert.equal(first.place.id, "calm-view");
  assert.ok(first.reasons.includes("calm vibe, like you asked"));
  assert.ok(first.reasons.includes("has a nice view"));
  assert.ok(first.score > second.score);
});

test("sunny and warm boosts outdoor places", () => {
  const places = [makePlace("cafe", { setting: "indoor" }), makePlace("garden", { setting: "outdoor" })];
  const result = rankPlaces(places, {}, { now: afternoon, weather: { ...clear, isSunnyAndWarm: true } });
  assert.equal(result[0].place.id, "garden");
  assert.ok(result[0].reasons.includes("sit outside in the sun"));
});

test("evening boosts goodInEvening places", () => {
  const places = [makePlace("day-cafe"), makePlace("rooftop", { goodInEvening: true })];
  assert.equal(rankPlaces(places, {}, { now: evening })[0].place.id, "rooftop");
  // In the afternoon the boost doesn't apply, so they tie (same rating) and keep their order.
  assert.equal(rankPlaces(places, {}, { now: afternoon })[0].place.id, "day-cafe");
});

test("rain in the last 48h pushes muddy-path places down, with a warning", () => {
  const places = [makePlace("forest-trail", { dirtPath: true }), makePlace("city-park")];
  const result = rankPlaces(places, {}, { now: afternoon, weather: { ...clear, rainedInLast48h: true } });
  assert.deepEqual(ids(result), ["city-park", "forest-trail"]);
  assert.ok(result[1].warnings.length > 0);
});

test("wants food boosts restaurants", () => {
  const places = [makePlace("coffee-kiosk"), makePlace("khinkali", { category: "Georgian restaurant" })];
  const [first] = rankPlaces(places, { wantsFood: true }, { now: afternoon });
  assert.equal(first.place.id, "khinkali");
  assert.ok(first.reasons.includes("serves food"));
});

test("evening is 18:00–05:00 Tbilisi time", () => {
  assert.equal(isEvening(new Date("2026-11-06T17:59+04:00")), false);
  assert.equal(isEvening(new Date("2026-11-06T18:00+04:00")), true);
  assert.equal(isEvening(new Date("2026-11-07T02:00+04:00")), true);
  assert.equal(isEvening(new Date("2026-11-07T05:00+04:00")), false);
});

test("low budget: pricey places are dropped, cheap ones come first, unknown price stays", () => {
  const list = [
    makePlace("pricey", { priceLevel: "100 ₾+", rating: 5 }),
    makePlace("mid", { priceLevel: "30–60 ₾", rating: 4.8 }),
    makePlace("cheap", { priceLevel: "10–20 ₾", rating: 4.5 }),
    makePlace("unknown-price", { priceLevel: null, rating: 4.5 }),
  ];
  const ids = rankPlaces(list, { lowBudget: true }, { now: new Date("2026-11-03T12:00:00+04:00") }).map((r) => r.place.id);
  assert.deepEqual(ids, ["cheap", "mid", "unknown-price"]);

  // Without lowBudget nothing changes: the best-rated pricey place is still first
  const all = rankPlaces(list, {}, { now: new Date("2026-11-03T12:00:00+04:00") }).map((r) => r.place.id);
  assert.equal(all[0], "pricey");
});

test("late at night: parks that are 'Open 24 hours' are skipped, outdoor bars with real hours stay", () => {
  const allDay = { mon: "Open 24 hours", tue: "Open 24 hours", wed: "Open 24 hours", thu: "Open 24 hours", fri: "Open 24 hours", sat: "Open 24 hours", sun: "Open 24 hours" };
  const bar = { mon: "19:00–05:00", tue: "19:00–05:00", wed: "19:00–05:00", thu: "19:00–05:00", fri: "19:00–05:00", sat: "19:00–05:00", sun: "19:00–05:00" };
  const list = [
    makePlace("park", { setting: "outdoor", hours: allDay, goodInEvening: true }),
    makePlace("no-hours-lake", { setting: "outdoor", hours: null }),
    makePlace("terrace-bar", { setting: "outdoor", hours: bar, goodInEvening: true }),
    makePlace("indoor-24h", { setting: "indoor", hours: allDay }),
  ];
  const at3am = new Date("2026-11-06T03:00+04:00");
  assert.deepEqual(ids(rankPlaces(list, {}, { now: at3am })).sort(), ["indoor-24h", "terrace-bar"]);

  // At 23:00 a park is still fine
  const at11pm = new Date("2026-11-06T23:00+04:00");
  assert.ok(ids(rankPlaces(list, {}, { now: at11pm })).includes("park"));
});

test("wants a drink: only bars, pubs, wine places and spaces that serve drinks; billiards are dropped", () => {
  const places = [
    makePlace("craft-beer", { category: "Craft beer bar" }),
    makePlace("hangout", { category: "Courtyard with bars, cafés & shops", offers: ["beer", "food"] }),
    makePlace("billiards", { category: "Pool billiard club" }),
    makePlace("coffee", { category: "Cafe", offers: ["coffee"] }),
  ];
  const result = rankPlaces(places, { wantsDrinks: true }, { now: evening, weather: clear });
  assert.deepEqual(ids(result).sort(), ["craft-beer", "hangout"]);
});

test("areaOf: Google's district first, otherwise the nearest part of town", () => {
  assert.equal(areaOf(makePlace("a", { district: "Saburtalo", lat: 41.7085, lng: 44.7625 })), "Saburtalo");
  assert.equal(areaOf(makePlace("b", { district: "Abanotubani" })), "Old Tbilisi");
  assert.equal(areaOf(makePlace("c", { district: null, lat: 41.7085, lng: 44.7625 })), "Vake");
  assert.equal(areaOf(makePlace("dedaena-bar", { district: null, lat: 41.6975, lng: 44.793 })), "Chughureti");
});

test("drinks and food together: a restaurant fits, an activity place doesn't", () => {
  const places = [makePlace("bistro", { category: "Georgian restaurant" }), makePlace("billiards", { category: "Pool billiard club" })];
  assert.deepEqual(ids(rankPlaces(places, { wantsDrinks: true, wantsFood: true }, { now: evening })), ["bistro"]);
  assert.deepEqual(ids(rankPlaces(places, { wantsDrinks: true }, { now: evening })), []);
});

test("the real data: no place breaks the occasion rules", () => {
  assert.equal(realPlaces.length, places.length);
  for (const place of places) {
    assert.ok(KINDS.includes(place.kind), `${place.id} has no valid kind`);
    assert.ok(place.occasions.length > 0, `${place.id} has no occasions left`);
    const exceptions = OCCASION_OVERRIDES.filter((o) => o.id === place.id).flatMap((o) => o.add);
    for (const occasion of place.occasions) {
      assert.ok(ALLOWED_OCCASIONS[place.kind].includes(occasion) || exceptions.includes(occasion), `${place.id}: ${occasion} isn't allowed for ${place.kind}`);
    }
    if (place.kind === "games" || place.kind === "sport") {
      const rest = place.occasions.filter((o) => o !== "friends" && o !== "fun" && !exceptions.includes(o));
      assert.deepEqual(rest, [], `${place.id} is ${place.kind}`);
    }
    if (place.kind === "park" || place.kind === "viewpoint") assert.ok(!place.occasions.includes("work"), place.id);
  }
});

test("occasion rules: games lose date, an override adds what the rules would drop, and every override says why", () => {
  assert.ok(!places.find((p) => p.id === "board-games-guild")?.occasions.includes("date"));
  assert.ok(places.find((p) => p.id === "mesto-board-games-club")?.occasions.includes("work"));
  assert.deepEqual(finalOccasions({ id: "x", kind: "sport", occasions: ["date", "fun", "work"] }), ["fun"]);
  for (const override of OCCASION_OVERRIDES) {
    assert.ok(override.reason.length > 10, override.id);
    assert.ok(places.some((p) => p.id === override.id), `${override.id} isn't a place`);
  }
});

test("dark outside: no outdoor place that's only nice in daylight; a lit-up park stays", () => {
  const places = [makePlace("waterfall", { setting: "outdoor", goodInEvening: false }), makePlace("rike", { setting: "outdoor", goodInEvening: true })];
  assert.deepEqual(ids(rankPlaces(places, {}, { now: evening, dark: true })), ["rike"]);
  assert.equal(rankPlaces(places, {}, { now: evening, dark: false }).length, 2); // a long summer evening, still light
});

test("occasion scores 0–3: on a date a calm cafe beats a park; the real data keeps every score between 0 and 3", () => {
  const cafe = makePlace("calm-cafe", { kind: "cafe", vibe: "calm", occasions: ["date", "relax"] });
  const park = makePlace("park", { kind: "park", setting: "both", occasions: ["date", "relax"] });
  const loudBar = makePlace("loud-bar", { kind: "bar", vibe: "lively", occasions: ["date", "friends"] });
  assert.equal(occasionScore(cafe, "date"), 3);
  assert.equal(occasionScore(park, "date"), 1);
  assert.equal(occasionScore(loudBar, "date"), 1);
  assert.equal(occasionScore(park, "work"), 0); // not marked for it
  assert.ok(occasionScore(park, "relax") > occasionScore(cafe, "date") - 1);

  const ranked = rankPlaces([park, cafe, loudBar], { occasion: "date" }, { now: afternoon });
  assert.equal(ranked[0].place.id, "calm-cafe");
  assert.deepEqual(bestForOccasion(ranked, "date").map((r) => r.place.id), ["calm-cafe"]);

  for (const place of places) {
    for (const occasion of OCCASIONS) {
      const score = occasionScore(place, occasion);
      assert.ok(score >= 0 && score <= 3, `${place.id} ${occasion}: ${score}`);
    }
  }
  for (const o of SCORE_OVERRIDES) assert.ok(o.reason.length > 10, `${o.id} needs a reason`);
});

test("what they want to do beats the occasion: a walk on a date → parks; board games on a date → yes", () => {
  const cafe = makePlace("calm-cafe", { kind: "cafe", vibe: "calm", occasions: ["date"] });
  const park = makePlace("park", { kind: "park", setting: "both", occasions: ["date", "relax"] });
  const games = makePlace("games", { kind: "games", occasions: ["friends", "fun"] }); // the rules took "date" away
  const walk = rankPlaces([cafe, park, games], { occasion: "date", activity: "walk" }, { now: afternoon });
  assert.deepEqual(walk.map((r) => r.place.id), ["park"]);
  const play = rankPlaces([cafe, park, games], { occasion: "date", activity: "games" }, { now: afternoon });
  assert.deepEqual(play.map((r) => r.place.id), ["games"]);
  // Without an activity, the occasion rule still keeps games away from a date
  assert.ok(!rankPlaces([cafe, park, games], { occasion: "date" }, { now: afternoon }).some((r) => r.place.id === "games"));
});

// ---------- Tie-breakers (steps 5 and 5b): only between places that fit equally well ----------
// Freedom Square; 0.009° of latitude ≈ 1 km north. All these places fit a date equally well.
// Closer-first happens in withinReach (lib/reach.ts), the only place that knows the distance limit really used.
const SQUARE = { lat: 41.6934, lng: 44.8015 };
const tieNow = { now: new Date("2026-11-06T15:00+04:00") };
const datePlace = (id: string, km: number, rating: number, reviewCount: number) =>
  makePlace(id, { occasions: ["date"], lat: SQUARE.lat + km * 0.009, lng: SQUARE.lng, rating, reviewCount });
const order = (list: Place[], transport?: Transport) => {
  const ranked = rankPlaces(list, { occasion: "date" }, tieNow);
  return (transport ? withinReach(ranked, { from: SQUARE, transport }) : ranked).map((r) => r.place.id);
};

test("the distance band is the limit ÷ 3: foot 0.5 km, bus ~1.33, taxi ~2.33, car ~3.33", () => {
  assert.equal(BANDS_PER_LIMIT, 3);
  assert.equal(distanceBandKm(1.5), 0.5);
  assert.ok(Math.abs(distanceBandKm(4) - 1.333) < 0.001);
  assert.ok(Math.abs(distanceBandKm(7) - 2.333) < 0.001);
});

test("equal fit: the closer place wins, even with a lower rating", () => {
  assert.deepEqual(order([datePlace("far-4.9", 3, 4.9, 900), datePlace("near-4.1", 0.3, 4.1, 900)], "taxi"), ["near-4.1", "far-4.9"]);
});

test("foot uses 0.5 km bands: in the same band the higher rating wins (more than 50 reviews)", () => {
  assert.deepEqual(order([datePlace("b-4.3", 1.1, 4.3, 400), datePlace("a-4.8", 1.3, 4.8, 400)], "foot"), ["a-4.8", "b-4.3"]);
});

test("a better rated place 0.4 km farther wins for a taxi user, not for a foot user", () => {
  const list = [datePlace("near-4.2", 0.3, 4.2, 400), datePlace("farther-4.9", 0.7, 4.9, 400)];
  assert.deepEqual(order(list, "foot"), ["near-4.2", "farther-4.9"]); // 0.3 and 0.7 km: different 0.5 km bands
  assert.deepEqual(order(list, "taxi"), ["farther-4.9", "near-4.2"]); // both in the first ~2.33 km band
});

test("widened: the bands come from the widened limit", () => {
  // On foot nothing within 1.5 km → ×1.5 = 2.25 km, so 0.75 km bands: 1.6 and 2.2 km are both in the 3rd band
  const list = [datePlace("1.6-4.2", 1.6, 4.2, 400), datePlace("2.2-4.9", 2.2, 4.9, 400)];
  assert.deepEqual(order(list, "foot"), ["2.2-4.9", "1.6-4.2"]);
});

test("50 reviews or fewer: never wins by rating, never removed", () => {
  const list = [datePlace("few-5.0", 1, 5.0, MIN_REVIEWS_FOR_RATING), datePlace("many-4.2", 1, 4.2, 51)];
  assert.deepEqual(order(list, "foot"), ["many-4.2", "few-5.0"]);
  assert.deepEqual(order(list), ["many-4.2", "few-5.0"]);
});

test("no location: rating only (distance is skipped)", () => {
  assert.deepEqual(order([datePlace("near-4.1", 0.3, 4.1, 900), datePlace("far-4.9", 9, 4.9, 900)]), ["far-4.9", "near-4.1"]);
});

test("a better fit still beats every tie-breaker: the rating is no longer part of the score", () => {
  const view = makePlace("view-4.0", { occasions: ["date"], view: true, rating: 4.0, reviewCount: 900, ...SQUARE });
  const plain = makePlace("plain-5.0", { occasions: ["date"], rating: 5.0, reviewCount: 900, ...SQUARE });
  assert.deepEqual(rankPlaces([plain, view], { occasion: "date", wantsView: true }, tieNow).map((r) => r.place.id), ["view-4.0", "plain-5.0"]);
});

test("the same input always gives the same order, whatever order the places come in", () => {
  const list = [datePlace("c", 1, 4.5, 100), datePlace("a", 1, 4.5, 100), datePlace("few-x", 1, 4.9, 10), datePlace("few-b", 1, 4.1, 3), datePlace("b", 1, 4.5, 100)];
  const expected = ["a", "b", "c", "few-b", "few-x"];
  for (const transport of ["foot", "taxi", undefined] as const) {
    assert.deepEqual(order(list, transport), expected);
    assert.deepEqual(order([...list].reverse(), transport), expected);
  }
  assert.equal(compareTies(list[0], list[0], { from: SQUARE, bandKm: 0.5 }), 0);
});

import assert from "node:assert/strict";
import test from "node:test";
import { places } from "./places.ts";
import { makePlace } from "./test-places.ts";
import { tipFacts } from "./tips.ts";

const FRIDAY_EVENING = new Date("2026-11-20T20:30+04:00");
const real = (id: string) => {
  const place = places.find((p) => p.id === id);
  assert.ok(place, `${id} is in places.json`);
  return place;
};

test("money is never a tip: See360's 'Expensive (100+ ₾ per person)' stays out", () => {
  const tips = tipFacts(real("see360-restaurant"), { now: FRIDAY_EVENING });
  assert.ok(tips.every((tip) => !/₾|expensive/i.test(tip)), tips.join(" | "));
});

test("service and price stay out: Cafe Stamba has no tip from its cons", () => {
  const stamba = real("cafe-stamba"); // cons: slow service, not cheap
  assert.deepEqual(tipFacts(stamba, { now: FRIDAY_EVENING }), ["takes reservations"]);
});

test("wheelchair access stays out, the closing time is a tip (Beletage)", () => {
  const tips = tipFacts(real("beletage-restaurant"), { now: FRIDAY_EVENING });
  assert.ok(tips.includes("Closes at 23:00"));
  assert.ok(tips.every((tip) => !/wheelchair/i.test(tip)));
});

test("booking and 'fills up' are tips (Zeche, 144 Stairs)", () => {
  assert.ok(tipFacts(real("zeche"), { now: FRIDAY_EVENING }).includes("Full on weekends, book a table"));
  const stairs = tipFacts(real("144-stairs"), { now: FRIDAY_EVENING });
  assert.ok(stairs.includes("Steep streets and many stairs to reach it"));
  assert.ok(stairs.includes("View-side tables fill up early"));
});

test("a park with nothing practical gets no tip", () => {
  assert.deepEqual(tipFacts(real("vake-park"), { now: FRIDAY_EVENING }), []);
});

test("quality complaints and 'upstairs' are not tips", () => {
  const place = makePlace("x", { cons: ["Food got worse after menu changes", "Upstairs seating is cramped", "Booking mix-ups reported"] });
  assert.deepEqual(tipFacts(place, { now: FRIDAY_EVENING }), []);
});

test("closing soon: the closing time from the hours, said only once", () => {
  const hours = { mon: "13:00–21:30", tue: "13:00–21:30", wed: "13:00–21:30", thu: "13:00–21:30", fri: "13:00–21:30", sat: "13:00–21:30", sun: "13:00–21:30" };
  const place = makePlace("x", { hours, cons: ["Closes at 21:30"] });
  assert.deepEqual(tipFacts(place, { now: FRIDAY_EVENING, closesInMinutes: 60 }), ["closes at 21:30"]);
  // Not closing soon: no hours tip from our code, the con still counts
  assert.deepEqual(tipFacts(place, { now: FRIDAY_EVENING }), ["Closes at 21:30"]);
});

test("a muddy path is a tip only after rain", () => {
  const place = makePlace("x", { dirtPath: true });
  assert.equal(tipFacts(place, { now: FRIDAY_EVENING, rainedInLast48h: true }).length, 1);
  assert.deepEqual(tipFacts(place, { now: FRIDAY_EVENING, rainedInLast48h: false }), []);
});

test("'takes reservations' only when no con already talks about booking", () => {
  const amenities = ["accepts reservations"];
  assert.deepEqual(tipFacts(makePlace("a", { amenities }), { now: FRIDAY_EVENING }), ["takes reservations"]);
  const withCon = makePlace("b", { amenities, cons: ["Reservations recommended for dinner"] });
  assert.deepEqual(tipFacts(withCon, { now: FRIDAY_EVENING }), ["Reservations recommended for dinner"]);
});

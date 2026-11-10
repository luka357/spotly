import assert from "node:assert/strict";
import test from "node:test";
import { describeEvent, eventToday, type PlaceEvent } from "./events.ts";
import { places } from "./places.ts";
import { rankPlaces } from "./rules.ts";
import { makePlace } from "./test-places.ts";
import eventsJson from "../data/events.json" with { type: "json" };

const jam: PlaceEvent = {
  placeId: "dedaena-bar", title: "Jam Session", category: "Concerts", date: "2026-11-10", start: "22:00", price: "20 ₾",
  url: "https://yolo.ge/en/poster/jam",
};
const events = [jam, { ...jam, date: "2026-11-17" }];
const at = (time: string) => new Date(`2026-11-10T${time}:00+04:00`);

test("an event counts today until two hours after it starts", () => {
  assert.equal(eventToday("dedaena-bar", at("12:00"), events), jam);
  assert.equal(eventToday("dedaena-bar", at("23:30"), events), jam);
  assert.equal(eventToday("dedaena-bar", at("23:59"), events), jam);
  assert.equal(eventToday("dedaena-bar", new Date("2026-11-11T12:00:00+04:00"), events), null); // next day: nothing
  assert.equal(eventToday("fabrika", at("20:00"), events), null);
});

test("an event that started over two hours ago is over", () => {
  const early = { ...jam, start: "18:00" };
  assert.equal(eventToday("dedaena-bar", at("19:30"), [early]), early);
  assert.equal(eventToday("dedaena-bar", at("20:30"), [early]), null);
});

test("one line for the AI: time, title, category and price", () => {
  assert.equal(describeEvent(jam), "22:00 Jam Session (Concerts, 20 ₾)");
  assert.equal(describeEvent({ ...jam, price: null }), "22:00 Jam Session (Concerts)");
});

test("wanting an event puts the place with one first, but only then", () => {
  const bars = [makePlace("bar-a", { rating: 4.8, kind: "bar" }), makePlace("dedaena-bar", { rating: 4.3, kind: "bar" })];
  const conditions = { now: at("20:00"), events };
  assert.equal(rankPlaces(bars, { wantsEvent: true }, conditions)[0].place.id, "dedaena-bar");
  assert.equal(rankPlaces(bars, {}, conditions)[0].place.id, "bar-a");
});

test("every collected event is at one of our places, with a real date, time and source", () => {
  const ids = new Set(places.map((p) => p.id));
  for (const event of eventsJson.events as PlaceEvent[]) {
    assert.ok(ids.has(event.placeId), `unknown place ${event.placeId}`);
    assert.match(event.date, /^\d{4}-\d\d-\d\d$/);
    assert.match(event.start, /^\d\d:\d\d$/);
    assert.match(event.url, /^https:\/\//);
  }
});

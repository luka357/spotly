// Tests for lib/hours.ts. Run with: npm test
// Uses Node's built-in test runner (no extra library needed).
import { test } from "node:test";
import assert from "node:assert/strict";
import { getOpenStatus, minutesUntilClose, parseDayHours } from "./hours.ts";
import type { WeekHours } from "./places.ts";

// A moment in Tbilisi time (UTC+4). 2026-11-06 is a Friday, 2026-11-07 a Saturday.
const at = (localTime: string) => new Date(`${localTime}+04:00`);

// Same hours every day, to keep the tests short.
const everyDay = (text: string | null): WeekHours => ({
  mon: text, tue: text, wed: text, thu: text, fri: text, sat: text, sun: text,
});

test("parses normal, after-midnight, split and special hours", () => {
  assert.deepEqual(parseDayHours("09:00–23:00"), [{ start: 540, end: 1380 }]);
  assert.deepEqual(parseDayHours("19:00–05:00"), [{ start: 1140, end: 1740 }]);
  assert.deepEqual(parseDayHours("13:00–00:00"), [{ start: 780, end: 1440 }]);
  assert.deepEqual(parseDayHours("08:00–11:00, 13:00–00:00"), [
    { start: 480, end: 660 },
    { start: 780, end: 1440 },
  ]);
  assert.deepEqual(parseDayHours("Open 24 hours"), [{ start: 0, end: 1440 }]);
  assert.deepEqual(parseDayHours("Closed"), []);
  assert.equal(parseDayHours(null), null);
  assert.equal(parseDayHours("ask the owner"), null);
});

test("open during normal hours", () => {
  assert.deepEqual(getOpenStatus(everyDay("09:00–23:00"), at("2026-11-06T15:00")), {
    isOpen: true,
    label: "Open till 23:00",
  });
});

test("closed before opening, says when it opens", () => {
  assert.deepEqual(getOpenStatus(everyDay("09:00–23:00"), at("2026-11-06T07:30")), {
    isOpen: false,
    label: "Opens at 09:00",
  });
});

test("closed late at night, opens tomorrow", () => {
  assert.deepEqual(getOpenStatus(everyDay("09:00–23:00"), at("2026-11-06T23:30")), {
    isOpen: false,
    label: "Opens tomorrow at 09:00",
  });
});

test("after midnight: Friday's 19:00–05:00 is still open on Saturday 01:00", () => {
  const hours = { ...everyDay("Closed"), fri: "19:00–05:00" };
  assert.deepEqual(getOpenStatus(hours, at("2026-11-07T01:00")), {
    isOpen: true,
    label: "Open till 05:00",
  });
});

test("closes at midnight: 13:00–00:00 is open at 23:30", () => {
  assert.deepEqual(getOpenStatus(everyDay("13:00–00:00"), at("2026-11-06T23:30")), {
    isOpen: true,
    label: "Open till 00:00",
  });
});

test("lunch break between two ranges", () => {
  assert.deepEqual(getOpenStatus(everyDay("08:00–11:00, 13:00–00:00"), at("2026-11-06T12:00")), {
    isOpen: false,
    label: "Opens at 13:00",
  });
});

test("open 24 hours", () => {
  assert.deepEqual(getOpenStatus(everyDay("Open 24 hours"), at("2026-11-06T03:00")), {
    isOpen: true,
    label: "Open 24 hours",
  });
});

test("unknown hours → null (the card shows no badge)", () => {
  assert.equal(getOpenStatus(everyDay(null), at("2026-11-06T15:00")), null);
  assert.equal(getOpenStatus(null, at("2026-11-06T15:00")), null);
});

test("uses Tbilisi time, not the server's time zone", () => {
  // 20:30 UTC = 00:30 next day in Tbilisi → a 09:00–23:00 place is closed.
  assert.equal(getOpenStatus(everyDay("09:00–23:00"), new Date("2026-11-06T20:30:00Z"))?.isOpen, false);
});

test("minutesUntilClose: today, after midnight, 24 hours, closed", () => {
  const hours = everyDay("10:00–02:00");
  assert.equal(minutesUntilClose(hours, at("2026-11-06T23:00")), 180);
  assert.equal(minutesUntilClose(hours, at("2026-11-07T01:30")), 30);
  assert.equal(minutesUntilClose(hours, at("2026-11-06T05:00")), null);
  assert.equal(minutesUntilClose(everyDay("Open 24 hours"), at("2026-11-06T05:00")), Infinity);
  assert.equal(minutesUntilClose(null, at("2026-11-06T05:00")), null);
});

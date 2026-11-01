// Tests for lib/weather-parse.ts. Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { describe, parseWeather, rainInLast48h, type OpenMeteoResponse } from "./weather-parse.ts";

// A fake Open-Meteo response: 72 hours of data ending at 2026-11-01T23:00, dry unless `rainAt` says otherwise.
function makeResponse(current: Partial<OpenMeteoResponse["current"]>, rainAt: Record<string, number> = {}): OpenMeteoResponse {
  const time: string[] = [];
  const precipitation: number[] = [];
  for (let i = 0; i < 72; i++) {
    const t = new Date(Date.UTC(2026, 9, 30, i)).toISOString().slice(0, 16); // from 2026-10-30T00:00
    time.push(t);
    precipitation.push(rainAt[t] ?? 0);
  }
  return {
    current: {
      time: "2026-11-01T15:00", temperature_2m: 20, precipitation: 0, weather_code: 0,
      wind_speed_10m: 5, wind_gusts_10m: 10, is_day: 1,
      ...current,
    },
    hourly: { time, precipitation },
  };
}

test("sunny, warm afternoon", () => {
  const w = parseWeather(makeResponse({}));
  assert.equal(w.label, "Sunny");
  assert.equal(w.temperature, 20);
  assert.deepEqual(w.now, { isRaining: false, isWindy: false, isSunnyAndWarm: true, rainedInLast48h: false });
});

test("sunny but cold is not 'sunny and warm'", () => {
  assert.equal(parseWeather(makeResponse({ temperature_2m: 9 })).now.isSunnyAndWarm, false);
});

test("clear night is not 'sunny', label says Clear", () => {
  const w = parseWeather(makeResponse({ is_day: 0 }));
  assert.equal(w.label, "Clear");
  assert.equal(w.now.isSunnyAndWarm, false);
});

test("rain codes and thunderstorms count as raining", () => {
  assert.equal(parseWeather(makeResponse({ weather_code: 63 })).now.isRaining, true);
  assert.equal(parseWeather(makeResponse({ weather_code: 95 })).now.isRaining, true);
  assert.equal(parseWeather(makeResponse({ weather_code: 3 })).now.isRaining, false);
});

test("measured precipitation counts as raining even if the code says cloudy", () => {
  assert.equal(parseWeather(makeResponse({ weather_code: 3, precipitation: 0.5 })).now.isRaining, true);
});

test("strong wind or strong gusts", () => {
  assert.equal(parseWeather(makeResponse({ wind_speed_10m: 40 })).now.isWindy, true);
  assert.equal(parseWeather(makeResponse({ wind_gusts_10m: 60 })).now.isWindy, true);
  assert.equal(parseWeather(makeResponse({ wind_speed_10m: 20, wind_gusts_10m: 30 })).now.isWindy, false);
});

test("rain in the last 48 h: counts only the window before now", () => {
  const data = makeResponse({}, {
    "2026-10-30T10:00": 5, // more than 48 h before 2026-11-01T15:00 → ignored
    "2026-10-31T20:00": 1.5,
    "2026-11-01T09:00": 1,
    "2026-11-01T20:00": 3, // in the future → ignored
  });
  assert.equal(rainInLast48h(data), 2.5);
  assert.equal(parseWeather(data).now.rainedInLast48h, true);
});

test("a little drizzle (under 2 mm) doesn't make paths muddy", () => {
  const data = makeResponse({}, { "2026-11-01T09:00": 1 });
  assert.equal(parseWeather(data).now.rainedInLast48h, false);
});

test("weather code labels", () => {
  assert.deepEqual(describe(2, true), { kind: "partly-cloudy", label: "Partly cloudy" });
  assert.deepEqual(describe(45, true), { kind: "fog", label: "Foggy" });
  assert.deepEqual(describe(73, true), { kind: "snow", label: "Snowy" });
  assert.deepEqual(describe(999, true), { kind: "cloudy", label: "Cloudy" });
});

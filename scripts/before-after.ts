// Before/after test for this week's new decision logic (PLAN-week.md, steps 0 and 9).
// Runs the same 15 real requests (from the friends' usage notes in Supabase) with a FIXED time, weather and
// location, so two runs can be compared fairly, and saves what Spotly showed to data/eval/<name>.json.
//
// Run (lite models only, so the flash models' 20 a day stay free for friends):
//   GEMINI_MODELS=gemini-3.5-flash-lite,gemini-3.1-flash-lite node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --env-file=.env.local scripts/before-after.ts before
// Step 9 runs the same with "after" instead of "before"; a check in between uses its own name, e.g. "step1".
// Uses 15 Gemini requests (sometimes a few more when a model is busy), one every 14 s (free limit ~5 a minute).

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { askAi, type AiInput, type AiTry } from "../lib/ai.ts";
import { runTurn, type ChatReply } from "../lib/chat.ts";
import { places, type Place } from "../lib/places.ts";
import type { Weather } from "../lib/weather-parse.ts";

// The 15 real first messages (Supabase, 8–14 Nov), as Spotly heard them. Left out: "მოიცა" and "hello hello...",
// which aren't requests. Voice messages are run as text: the notes keep what Spotly heard, not the sound.
const REQUESTS: { text: string; source: "chip" | "friend" }[] = [
  { text: "Quiet spot to work", source: "chip" },
  { text: "Something fun with friends", source: "chip" },
  { text: "First date, nice view", source: "chip" },
  { text: "Weekend walk in a park", source: "chip" },
  { text: "Cheap date idea", source: "chip" },
  { text: "Somewhere cozy", source: "chip" },
  { text: "Still open, late drinks", source: "chip" },
  { text: "Cold out, a warm café", source: "chip" },
  { text: "Dinner date, nice view", source: "chip" },
  { text: "გამარჯობა. სადმე იმ ერთი თუ არის ახლო მომავალში მაინტერესებს. მოვძებნოთ.", source: "friend" },
  { text: "მე და ჩემს მეგობრებს გვინდა დასასვენებლად წასვლა სადმე, რომ", source: "friend" },
  { text: "მინდა მეგობრებთან ერთად წავიდე სადმე დასასვენებლად და არის რამე ივენთი აქ?", source: "friend" },
  { text: "მინდა მეგობრებთან ერთად სადმე წასვლა, სადაც გავერთობით, თან დავლევთ, თან თუ ივენთი იქნება უკეთესია.", source: "friend" },
  { text: "like me and my boyfriend, we want to go somewhere chill or place, but some like quiet one. Where should we go?", source: "friend" },
  { text: "sherloki თუ არის სიაში?", source: "friend" },
];

// Fixed conditions: the same for "before" and "after"
const NOW = "2026-11-20T20:30+04:00"; // a Friday evening
const WEATHER: Weather = {
  temperature: 12, label: "Cloudy", kind: "cloudy", isDay: false, sunrise: 450, sunset: 1060,
  now: { isRaining: false, isWindy: false, isSunnyAndWarm: false, rainedInLast48h: false },
};
// The user's location: Freedom Square, the middle of town. The current code doesn't use a location yet;
// the distances below are measured from here so "before" and "after" can be compared.
const LOCATION = { name: "Freedom Square", lat: 41.6934, lng: 44.8015 };

// Straight-line distance in km, rounded to 0.1 (step 2 adds the real helper to lib/; this is only for the report)
function km(place: Place): number {
  const r = Math.PI / 180;
  const a = Math.sin(((place.lat - LOCATION.lat) * r) / 2) ** 2 +
    Math.cos(LOCATION.lat * r) * Math.cos(place.lat * r) * Math.sin(((place.lng - LOCATION.lng) * r) / 2) ** 2;
  return Math.round(2 * 6371 * Math.asin(Math.sqrt(a)) * 10) / 10;
}

// "before" (step 0), "after" (step 9), or a check in between, e.g. "step1". A saved run is never overwritten.
const name = process.argv[2] ?? "";
if (!/^[a-z0-9-]+$/.test(name)) {
  console.error('Say which run this is: "before", "after", or a short name like "step1".');
  process.exit(1);
}
if (existsSync(`data/eval/${name}.json`)) {
  console.error(`data/eval/${name}.json already exists: delete it first, or pick another name.`);
  process.exit(1);
}
const models = process.env.GEMINI_MODELS?.split(",").map((m) => m.trim()).filter(Boolean) ?? [];
if (!models.length || models.some((m) => !m.includes("lite"))) {
  console.error("Set GEMINI_MODELS to lite models only, e.g. GEMINI_MODELS=gemini-3.5-flash-lite,gemini-3.1-flash-lite");
  process.exit(1);
}

function describe(r: ChatReply) {
  const shown = (p: Place) => ({ id: p.id, name: p.name, kind: p.kind, rating: p.rating, km: km(p) });
  return {
    reply: r.reply,
    question: r.question?.text ?? null,
    main: r.pick ? { ...shown(r.pick.main.place), why: r.pick.main.why } : null,
    alternatives: r.pick?.alternatives.map((a) => ({ ...shown(a.place), difference: a.difference })) ?? [],
    after: r.pick?.after ? shown(r.pick.after.place) : null,
    nudge: r.pick?.nudge || null,
  };
}

const results = [];
for (const [i, request] of REQUESTS.entries()) {
  if (i > 0) await new Promise((resolve) => setTimeout(resolve, 14_000));
  const tries: AiTry[] = [];
  const started = Date.now();
  const r = await runTurn({
    messages: [{ role: "user", text: request.text }],
    excludeIds: [],
    places,
    now: new Date(NOW),
    weather: WEATHER,
    ask: (input: AiInput) => askAi(input, tries),
    events: [], // no events, so the real data/events.json dates don't change the answers
  });
  const seconds = Math.round((Date.now() - started) / 100) / 10;
  const model = tries.find((t) => t.outcome === "ok")?.model ?? null;
  const result = { n: i + 1, request: request.text, source: request.source, model, seconds, ...describe(r) };
  results.push(result);
  const main = result.main ? `${result.main.name} (${result.main.km} km)` : `no place: ${result.question ?? result.reply}`;
  console.log(`${String(i + 1).padStart(2)}. ${request.text.slice(0, 50).padEnd(50)} → ${main}`);
}

mkdirSync("data/eval", { recursive: true });
const file = `data/eval/${name}.json`;
const report = {
  run: name,
  ranAt: new Date().toISOString(),
  conditions: { now: NOW, weather: `${WEATHER.label}, ${WEATHER.temperature}°C, no rain, no wind`, location: LOCATION, events: "none" },
  models,
  answered: results.filter((r) => r.main).length,
  results,
};
writeFileSync(file, JSON.stringify(report, null, 2) + "\n");
console.log(`\nSaved ${file}: ${report.answered} of ${results.length} with a place.`);

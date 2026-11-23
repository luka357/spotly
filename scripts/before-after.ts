// Before/after test for this week's new decision logic (PLAN-week.md, steps 0 and 9).
// Runs the same 15 real requests (from the friends' usage notes in Supabase) with a FIXED time, weather and
// location, so two runs can be compared fairly, and saves what Spotly showed to data/eval/<name>.json.
//
// Run (lite models only, so the flash models' 20 a day stay free for friends):
//   GEMINI_MODELS=gemini-3.5-flash-lite,gemini-3.1-flash-lite node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --env-file=.env.local scripts/before-after.ts before
// Step 9 runs the same with "after" instead of "before"; a check in between uses its own name, e.g. "step1".
// Step 9 (the retest): a second word says where the user stands (needs the code from step 6 on):
//   ... scripts/before-after.ts new-freedom-1 freedom      (or saburtalo, vera; leave it out = no location)
// The transport is Skip (the taxi distance), like a user who doesn't answer, unless a third word says it:
//   ... scripts/before-after.ts foot-saburtalo-1 saburtalo foot
// Uses 15 Gemini requests, one every 14 s (free limit ~5 a minute). A request where every model was busy is
// tried again (up to 3 more times, 30 s apart); the report keeps how many tries it took and the seconds.

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { askAi, type AiInput, type AiResult, type AiTry } from "../lib/ai.ts";
import { runTurn, type ChatReply } from "../lib/chat.ts";
import { places, type Place } from "../lib/places.ts";
import type { Weather } from "../lib/weather-parse.ts";
import { MAX_KM, type Transport } from "../lib/transport.ts";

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
// Where the user stands (step 9). No location: the distances in the report are measured from Freedom Square.
const LOCATIONS = {
  freedom: { name: "Freedom Square", lat: 41.6934, lng: 44.8015 },
  saburtalo: { name: "Saburtalo (Kazbegi Ave)", lat: 41.7255, lng: 44.756 }, // the Saburtalo area button
  vera: { name: "Vera (Vasil Barnov St)", lat: 41.704, lng: 44.783 }, // the Vera area button
} as const;
const where = process.argv[3];
if (where !== undefined && !(where in LOCATIONS)) {
  console.error(`The location should be "freedom", "saburtalo", "vera" or left out, not "${where}".`);
  process.exit(1);
}
const FROM = where ? LOCATIONS[where as keyof typeof LOCATIONS] : null;
const LOCATION = FROM ?? LOCATIONS.freedom;
// A third word: how they go (foot, bus, taxi, car). Left out = Skip (the taxi distance).
const TRANSPORT = (process.argv[4] ?? null) as Transport | null;
if (TRANSPORT !== null && !(TRANSPORT in MAX_KM)) {
  console.error(`The transport should be foot, bus, taxi, car or left out, not "${TRANSPORT}".`);
  process.exit(1);
}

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

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const MAX_RETRIES = 3;
// 22 Nov: one AI call never came back (after a model timed out, the process waited 35 min). So: an answer that
// takes longer than this counts as busy, and the request is tried again. Only this script; the app is unchanged.
const WATCHDOG_MS = 60_000;
function withWatchdog(call: Promise<AiResult>, tries: AiTry[]): Promise<AiResult> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const hung = new Promise<AiResult>((resolve) => {
    timer = setTimeout(() => {
      console.warn(`[watchdog] no answer after ${WATCHDOG_MS / 1000} s: trying again`);
      tries.push({ model: "watchdog", outcome: "hung", ms: WATCHDOG_MS });
      resolve({ ok: false, reason: "busy" });
    }, WATCHDOG_MS);
  });
  return Promise.race([call, hung]).finally(() => clearTimeout(timer));
}
const results = [];
for (const [i, request] of REQUESTS.entries()) {
  if (i > 0) await wait(14_000);
  let tries: AiTry[] = [];
  let r: ChatReply | null = null;
  let seconds = 0;
  let attempts = 0;
  const firstStarted = Date.now();
  // Every model busy (or failing): try the same request again, it says nothing about our code
  while (attempts === 0 || (!tries.some((t) => t.outcome === "ok") && attempts <= MAX_RETRIES)) {
    if (attempts > 0) await wait(30_000);
    attempts++;
    tries = [];
    const started = Date.now();
    r = await runTurn({
      messages: [{ role: "user", text: request.text }],
      excludeIds: [],
      places,
      now: new Date(NOW),
      weather: WEATHER,
      ask: (input: AiInput) => withWatchdog(askAi(input, tries), tries),
      events: [], // no events, so the real data/events.json dates don't change the answers
      reach: FROM ? { from: FROM, transport: TRANSPORT } : null, // ignored by the code before step 6
    });
    seconds = Math.round((Date.now() - started) / 100) / 10;
  }
  const model = tries.find((t) => t.outcome === "ok")?.model ?? null;
  const totalSeconds = Math.round((Date.now() - firstStarted) / 100) / 10;
  const result = { n: i + 1, request: request.text, source: request.source, model, seconds, attempts, totalSeconds, ...describe(r!) };
  results.push(result);
  const main = result.main ? `${result.main.name} (${result.main.km} km)` : `no place: ${result.question ?? result.reply}`;
  console.log(`${String(i + 1).padStart(2)}. ${request.text.slice(0, 50).padEnd(50)} → ${main}`);
}

mkdirSync("data/eval", { recursive: true });
const file = `data/eval/${name}.json`;
const report = {
  run: name,
  ranAt: new Date().toISOString(),
  conditions: { now: NOW, weather: `${WEATHER.label}, ${WEATHER.temperature}°C, no rain, no wind`, location: FROM, transport: FROM ? (TRANSPORT ?? "skip (taxi)") : null, kmFrom: LOCATION.name, events: "none" },
  models,
  answered: results.filter((r) => r.main).length,
  results,
};
writeFileSync(file, JSON.stringify(report, null, 2) + "\n");
console.log(`\nSaved ${file}: ${report.answered} of ${results.length} with a place.`);
process.exit(0); // a call the watchdog gave up on may still hold the connection open: don't wait for it

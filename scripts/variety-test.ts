// Variety test (PLAN-week.md, step 8): one browser taps the same chip on 5 visits in a row. Each visit is a new
// conversation, and like the real browser it sends the "last 5 places" memory (recentIds) with the message.
// Counts how often a main place came back. Same fixed time, weather and place as the retest (Freedom Square, Skip).
// The memory is kept here in the script (like lib/recent-picks.ts does in localStorage), so the same script runs
// on the old code too (from a side folder at c8506d1): the old code just ignores recentIds.
//   GEMINI_MODELS=gemini-3.5-flash-lite,gemini-3.1-flash-lite node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --env-file=.env.local scripts/variety-test.ts variety-new
// Uses 5 Gemini requests, one every 14 s. A request where every model was busy is tried again (up to 3 times).

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { askAi, type AiInput, type AiTry } from "../lib/ai.ts";
import { runTurn, type ChatReply } from "../lib/chat.ts";
import { places } from "../lib/places.ts";
import type { Weather } from "../lib/weather-parse.ts";

const MESSAGES = Array(5).fill("Somewhere cozy"); // a chip on Home: the case variety was built for
const RECENT_MAX = 5;
const NOW = "2026-11-20T20:30+04:00"; // the retest's Friday evening
const WEATHER: Weather = {
  temperature: 12, label: "Cloudy", kind: "cloudy", isDay: false, sunrise: 450, sunset: 1060,
  now: { isRaining: false, isWindy: false, isSunnyAndWarm: false, rainedInLast48h: false },
};
const FROM = { lat: 41.6934, lng: 44.8015 }; // Freedom Square

const name = process.argv[2] ?? "";
if (!/^[a-z0-9-]+$/.test(name) || existsSync(`data/eval/${name}.json`)) {
  console.error("Give a new short run name, e.g. variety-new (a saved run is never overwritten).");
  process.exit(1);
}
const models = process.env.GEMINI_MODELS?.split(",").map((m) => m.trim()).filter(Boolean) ?? [];
if (!models.length || models.some((m) => !m.includes("lite"))) {
  console.error("Set GEMINI_MODELS to lite models only.");
  process.exit(1);
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
let recent: string[] = [];
const visits = [];
for (const [i, text] of MESSAGES.entries()) {
  if (i > 0) await wait(14_000);
  let r: ChatReply | null = null;
  let tries: AiTry[] = [];
  let attempts = 0;
  while (attempts === 0 || (!tries.some((t) => t.outcome === "ok") && attempts <= 3)) {
    if (attempts > 0) await wait(30_000);
    attempts++;
    tries = [];
    r = await runTurn({
      messages: [{ role: "user", text }],
      excludeIds: [],
      places,
      now: new Date(NOW),
      weather: WEATHER,
      ask: (input: AiInput) => askAi(input, tries),
      events: [],
      reach: { from: FROM, transport: null }, // ignored by the old code
      recentIds: recent, // ignored by the old code
    });
  }
  const main = r!.pick?.main.place ?? null;
  visits.push({ visit: i + 1, text, sentRecent: [...recent], main: main && { id: main.id, name: main.name }, question: r!.question?.text ?? null, attempts });
  console.log(`${i + 1}. sent ${recent.length} recent → ${main ? main.name : `no place: ${r!.question?.text ?? r!.reply}`}`);
  if (main) recent = [...recent.filter((id) => id !== main.id), main.id].slice(-RECENT_MAX);
}

const ids = visits.flatMap((v) => (v.main ? [v.main.id] : []));
const repeats = ids.length - new Set(ids).size;
mkdirSync("data/eval", { recursive: true });
writeFileSync(`data/eval/${name}.json`, JSON.stringify({ run: name, ranAt: new Date().toISOString(), models, visits, repeats }, null, 2) + "\n");
console.log(`\nSaved data/eval/${name}.json: ${ids.length} places, ${new Set(ids).size} different, ${repeats} repeats.`);
process.exit(0);

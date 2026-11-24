// How often does the AI set an activity the user never said? (The Luza case, 22 Nov.) 3 requests with no activity
// in them, 10 times each, on foot from a made-up point in Dighomi (~0.8 km from The Billiard Club LUZA, where only
// 2 games places are in walking reach), Sunday 20:40. Counts the AI's own activity (before our check drops it) and
// shows what Spotly answered in the end. Run it on today's code, and on the code before the prompt line from a
// side folder, to compare the prompts.
//   GEMINI_MODELS=gemini-3.5-flash-lite,gemini-3.1-flash-lite node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --env-file=.env.local scripts/activity-count.ts activity-new
// Uses 30 Gemini requests, one every 14 s (plus a retry when every model is busy).

import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { askAi, type AiInput, type AiTry } from "../lib/ai.ts";
import { runTurn } from "../lib/chat.ts";
import { places } from "../lib/places.ts";
import type { Weather } from "../lib/weather-parse.ts";

const REQUESTS = ["Cheap date idea", "First date, nice view", "Somewhere to sit with friends tonight"];
const RUNS = 10;
const NOW = new Date("2026-11-22T20:40+04:00");
const WEATHER: Weather = {
  temperature: 9, label: "Cloudy", kind: "cloudy", isDay: false, sunrise: 450, sunset: 1060,
  now: { isRaining: false, isWindy: false, isSunnyAndWarm: false, rainedInLast48h: false },
};
const FROM = { lat: 41.785, lng: 44.76 }; // made up, not anyone's real location

const name = process.argv[2] ?? "";
if (!/^[a-z0-9-]+$/.test(name) || existsSync(`data/eval/${name}.json`)) {
  console.error("Give a new short run name, e.g. activity-new (a saved run is never overwritten).");
  process.exit(1);
}
const models = process.env.GEMINI_MODELS?.split(",").map((m) => m.trim()).filter(Boolean) ?? [];
if (!models.length || models.some((m) => !m.includes("lite"))) {
  console.error("Set GEMINI_MODELS to lite models only.");
  process.exit(1);
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const results = [];
for (let run = 1; run <= RUNS; run++) {
  for (const text of REQUESTS) {
    if (results.length > 0) await wait(14_000);
    let aiActivity: string | null = null;
    let tries: AiTry[] = [];
    let attempts = 0;
    let r;
    while (attempts === 0 || (!tries.some((t) => t.outcome === "ok") && attempts <= 2)) {
      if (attempts > 0) await wait(30_000);
      attempts++;
      tries = [];
      r = await runTurn({
        messages: [{ role: "user", text }], excludeIds: [], places, now: NOW, weather: WEATHER, events: [],
        reach: { from: FROM, transport: "foot" },
        ask: async (input: AiInput) => {
          const result = await askAi(input, tries);
          // The AI's own activity, before lib/chat.ts checks it against the user's words
          if (result.ok) aiActivity = result.answer.preferences.activity ?? null;
          return result;
        },
      });
    }
    const main = r!.pick?.main.place ?? null;
    results.push({ run, text, aiActivity, main: main?.id ?? null, farther: r!.pick?.farther || null, question: r!.question?.text ?? null, answered: tries.some((t) => t.outcome === "ok") });
    console.log(`${run}. ${text.padEnd(38)} AI activity: ${aiActivity ?? "none"} → ${main ? main.name : r!.question?.text ?? r!.reply}${r!.pick?.farther ? " (farther)" : ""}`);
  }
}

mkdirSync("data/eval", { recursive: true });
writeFileSync(`data/eval/${name}.json`, JSON.stringify({ run: name, ranAt: new Date().toISOString(), models, results }, null, 2) + "\n");
const answered = results.filter((x) => x.answered);
console.log(`\nSaved data/eval/${name}.json. The AI set an activity in ${answered.filter((x) => x.aiActivity).length} of ${answered.length} answers.`);
for (const text of REQUESTS) {
  const mine = answered.filter((x) => x.text === text);
  console.log(`  ${text.padEnd(38)} activity ${mine.filter((x) => x.aiActivity).length}/${mine.length}, LUZA final ${mine.filter((x) => x.main === "the-billiard-club-luza").length}/${mine.length}`);
}
process.exit(0);

// Price and time check (8 Dec, kept for step 4 of the Good to know work): runs the 15 real requests like scripts/before-after.ts
// (Friday 20:30, cloudy 12°C, no events, no location, lite models) and checks every price and time
// in each "why" (and alternative "difference") against that place's own data.
// Run from the project folder:
//   GEMINI_MODELS=gemini-3.5-flash-lite,gemini-3.1-flash-lite node --env-file=.env.local scripts/check-prices-times.ts
import { writeFileSync } from "node:fs";
const P = "../lib/";
const { askAi } = await import(new URL(P + "ai.ts", import.meta.url).href);
const { runTurn } = await import(new URL(P + "chat.ts", import.meta.url).href);
const { places } = await import(new URL(P + "places.ts", import.meta.url).href);
const { getBudget, priceText } = await import(new URL(P + "budget.ts", import.meta.url).href);
const { getOpenStatus, minutesUntilClose } = await import(new URL(P + "hours.ts", import.meta.url).href);

const REQUESTS = [
  "Quiet spot to work", "Something fun with friends", "First date, nice view", "Weekend walk in a park",
  "Cheap date idea", "Somewhere cozy", "Still open, late drinks", "Cold out, a warm café", "Dinner date, nice view",
  "გამარჯობა. სადმე იმ ერთი თუ არის ახლო მომავალში მაინტერესებს. მოვძებნოთ.",
  "მე და ჩემს მეგობრებს გვინდა დასასვენებლად წასვლა სადმე, რომ",
  "მინდა მეგობრებთან ერთად წავიდე სადმე დასასვენებლად და არის რამე ივენთი აქ?",
  "მინდა მეგობრებთან ერთად სადმე წასვლა, სადაც გავერთობით, თან დავლევთ, თან თუ ივენთი იქნება უკეთესია.",
  "like me and my boyfriend, we want to go somewhere chill or place, but some like quiet one. Where should we go?",
  "sherloki თუ არის სიაში?",
];
const NOW = new Date("2026-11-20T20:30+04:00"); // Friday evening, same as before-after.ts
const WEATHER = {
  temperature: 12, label: "Cloudy", kind: "cloudy", isDay: false, sunrise: 450, sunset: 1060,
  now: { isRaining: false, isWindy: false, isSunnyAndWarm: false, rainedInLast48h: false },
};

const nums = (s: string) => [...s.matchAll(/\d+/g)].map((m) => Number(m[0]));

/** Every fact the AI saw for this place, and the numbers in it. */
function facts(place: any) {
  const budget = getBudget(place);
  const status = getOpenStatus(place.hours, NOW);
  const left = minutesUntilClose(place.hours, NOW);
  const priceLines = budget ? [priceText(budget), priceText(budget, true), budget.note ?? ""] : ["price unknown"];
  const text = [place.summary, ...place.pros, ...place.cons, place.recentReviews ?? ""].join(" ");
  const priceNums = new Set([...priceLines.flatMap(nums), ...nums(text)]);
  // Times: today's hours (Friday) plus the open label, as minutes after midnight
  const timeText = `${place.hours?.fri ?? ""} ${status?.label ?? ""} ${text}`;
  const times = new Set<number>();
  for (const m of timeText.matchAll(/(\d{1,2}):(\d{2})/g)) times.add((Number(m[1]) % 24) * 60 + Number(m[2]));
  if (/24 hours/i.test(timeText)) times.add(-1);
  return { budget, priceLines, status: status?.label ?? "no hours", left, priceNums, times, hours: place.hours?.fri ?? null };
}

type Issue = string;
function check(text: string, place: any, forTwo: boolean): { found: string[]; issues: Issue[] } {
  const f = facts(place);
  const found: string[] = [];
  const issues: Issue[] = [];
  // Prices: a number (or range) next to ₾ / lari / ლარ / GEL
  const money = /(\d+)(?:\s*[–\-]\s*(\d+))?\s*(?:₾|lari|ლარ\S*|gel)|(?:₾|gel)\s*(\d+)/gi;
  for (const m of text.matchAll(money)) {
    found.push(m[0]);
    for (const n of [m[1], m[2], m[3]].filter(Boolean).map(Number)) {
      if (!f.priceNums.has(n)) issues.push(`price "${m[0]}" — data: ${f.priceLines.join(" / ")}`);
    }
  }
  // Money words with no number: shown for a human look
  if (/free|უფასო/i.test(text) && f.budget?.level !== "free") issues.push(`says "free" — data: ${f.priceLines[0]}`);
  if (/(lari|ლარ)/i.test(text) && !/\d\s*(lari|ლარ)/i.test(text)) found.push("(money word without a digit: check by eye)");
  // Clock times: 23:00, 11pm, 11 p.m., "23 საათამდე", midnight / შუაღამე
  const clock = /(\d{1,2})[:.](\d{2})|(\d{1,2})\s*(a\.?m\.?|p\.?m\.?)|(\d{1,2})\s*საათ|(midnight|შუაღამ\S*)/gi;
  for (const m of text.matchAll(clock)) {
    found.push(m[0]);
    let minutes: number;
    if (m[1]) minutes = (Number(m[1]) % 24) * 60 + Number(m[2]);
    else if (m[3]) minutes = ((Number(m[3]) % 12) + (/p/i.test(m[4]) ? 12 : 0)) * 60;
    else if (m[5]) minutes = (Number(m[5]) % 24) * 60;
    else minutes = 0; // midnight
    if (!f.times.has(minutes)) issues.push(`time "${m[0]}" — data: Fri ${f.hours ?? "unknown"}, ${f.status}`);
  }
  // "closes in 45 minutes" / "45 წუთში"
  for (const m of text.matchAll(/(\d+)\s*(min\S*|წუთ\S*)/gi)) {
    found.push(m[0]);
    if (f.left === null || Math.abs(f.left - Number(m[1])) > 5) issues.push(`"${m[0]}" — data: closes in ${f.left ?? "?"} min`);
  }
  // Hours written in words ("open all night", "24 საათი")
  if (/all night|24 hours|24 საათ|მთელი ღამე/i.test(text) && !f.times.has(-1)) issues.push(`"open all night/24h" — data: Fri ${f.hours ?? "unknown"}`);
  return { found, issues };
}

const out: any[] = [];
for (const [i, text] of REQUESTS.entries()) {
  if (i > 0) await new Promise((r) => setTimeout(r, 14_000));
  let reply: any;
  for (let attempt = 0; attempt < 3; attempt++) {
    const tries: any[] = [];
    reply = await runTurn({
      messages: [{ role: "user", text }], excludeIds: [], places, now: NOW, weather: WEATHER,
      ask: (input: any) => askAi(input, tries), events: [], reach: null,
    });
    if (tries.some((t) => t.outcome === "ok") || reply.pick || reply.question) break;
    await new Promise((r) => setTimeout(r, 30_000));
  }
  const row: any = { n: i + 1, request: text, reply: reply.reply, question: reply.question?.text ?? null };
  if (reply.pick) {
    const forTwo = reply.pick.forTwo;
    const items = [
      { role: "main why", place: reply.pick.main.place, text: reply.pick.main.why },
      ...(reply.pick.main.goodToKnow ? [{ role: "goodToKnow", place: reply.pick.main.place, text: reply.pick.main.goodToKnow }] : []),
      ...reply.pick.alternatives.map((a: any) => ({ role: "alt difference", place: a.place, text: a.difference })),
    ];
    row.checks = items.map((it) => ({ role: it.role, place: it.place.name, text: it.text, ...check(it.text, it.place, forTwo) }));
  }
  out.push(row);
  const issues = (row.checks ?? []).flatMap((c: any) => c.issues);
  console.log(`${String(i + 1).padStart(2)}. ${text.slice(0, 40).padEnd(40)} → ${row.checks?.[0]?.place ?? "no pick"} | found: ${(row.checks ?? []).flatMap((c: any) => c.found).join(", ") || "-"} | issues: ${issues.length}`);
}
writeFileSync("data/eval/price-time-results.json", JSON.stringify(out, null, 2));
console.log("saved data/eval/price-time-results.json");
process.exit(0);

// Collects upcoming events at OUR places from yolo.ge (a Georgian events listing; robots.txt allows reading it).
// Local tool, run by hand about once a week; Spotly itself never calls yolo.ge.
//   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/collect-events.ts
// Writes data/events.json. Read through the printed list before committing: it's what friends will see.
//
// Honest by design: an event is only kept if yolo.ge names one of our places as the venue (exact names in
// VENUES below) and its own page gives a date and a start time. Nothing is guessed.

import { writeFileSync } from "node:fs";
import { places } from "../lib/places.ts";
import type { EventsFile, PlaceEvent } from "../lib/events.ts";

// yolo.ge's venue name (lower case) → our place ID. Add a line when the run prints an unknown venue that is ours.
const VENUES: Record<string, string> = {
  "dedaena bar": "dedaena-bar",
  "wine factory n1": "wine-factory-n1",
  "wine factory": "wine-factory-n1",
  fabrika: "fabrika",
  "fabrika tbilisi": "fabrika",
  zeche: "zeche",
  "stamba hotel": "cafe-stamba",
  "cafe stamba": "cafe-stamba",
  "mtatsminda park": "mtatsminda-park",
  "mziuri park": "mziuri-park",
  "vake park": "vake-park",
  "rike park": "rike-park",
  "lisi lake": "lisi-lake-green-zone",
  "ishvi brewery": "ishvi-brewery-beer-garden",
  "vuoksa bar": "vuoksa-bar",
  "crossroads bar": "crossroads-bar",
  "board games guild": "board-games-guild",
  "mesto board games club": "mesto-board-games-club",
  "144 stairs": "144-stairs",
};

// The listing pages: all posters, every category, and the venue pages of our places that yolo.ge has
const BASE = "https://yolo.ge/en";
const PAGES = [
  "/posters",
  ...["musical", "nightlife", "cafe", "others", "festivals", "gastronomic", "exhibition", "education", "sports", "theater", "movies"].map((c) => `/posters/${c}`),
  ...["dedaena-bar", "fabrika", "stamba-hotel", "mtatsminda-park", "mziuri-park", "vake-park"].map((v) => `/location/${v}`),
];
const DAYS_AHEAD = 14;
const PAUSE_MS = 1_000; // one page at a time, a second apart: be gentle with their site

type Card = { url: string; category: string; title: string; venue: string };

const pause = () => new Promise((resolve) => setTimeout(resolve, PAUSE_MS));

async function get(path: string): Promise<string | null> {
  try {
    const response = await fetch(path.startsWith("http") ? path : BASE + path, {
      headers: { "User-Agent": "Spotly event collector (student project, run by hand weekly)" },
      signal: AbortSignal.timeout(60_000),
    });
    return response.ok ? await response.text() : null;
  } catch {
    return null;
  } finally {
    await pause();
  }
}

/** HTML → plain text: tags out, entities decoded, spaces squeezed. */
function plain(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

/** The event cards on a listing page. Each card starts at data-js-link="…/poster/…". */
function readCards(html: string): Card[] {
  const cards: Card[] = [];
  for (const chunk of html.split('data-js-link="').slice(1)) {
    const url = chunk.slice(0, chunk.indexOf('"'));
    if (!url.includes("/poster/")) continue;
    const part = chunk.slice(0, 6000); // one card is ~3 KB: never read into the next one
    const category = part.match(/item_category">([\s\S]*?)<\/a>/)?.[1];
    const title = part.match(/item_title">([\s\S]*?)<\/a>/)?.[1];
    const texts = [...part.matchAll(/item_text">([\s\S]*?)<\/span>/g)].map((m) => plain(m[1]));
    if (!title || texts.length < 2) continue;
    cards.push({ url, category: plain(category ?? ""), title: plain(title), venue: texts[1] });
  }
  return cards;
}

/** The dates and start times on an event's own page: "Schedule 10.11.2026 Tuesday 22:00 20 ₾ …". */
function readSchedule(html: string): { date: string; start: string; price: string | null }[] {
  const text = plain(html);
  // The page title says "Events Schedule" too: the real list is "Schedule" followed by a date
  // (Some pages put "Select a date" in between.)
  const from = text.search(/Schedule (?:Select a date )?(?=\d\d\.\d\d\.\d{4})/);
  if (from < 0) return [];
  const schedule = text.slice(from, text.indexOf("Description", from));
  // "10.11.2026 Tuesday 22:00 20 ₾", "05.12.2026 Saturday 22:00 40 ₾ - 50 ₾", "12.11.2026 Thursday 20:00 more"
  const rows = [...schedule.matchAll(/(\d\d)\.(\d\d)\.(\d{4}) [A-Z][a-z]+ (\d\d:\d\d)(?: (\d+(?:[.,]\d+)? ₾(?: - \d+(?:[.,]\d+)? ₾)?)| (Free))?/g)];
  const seen = new Set<string>(); // some pages list the same date twice
  return rows
    .map(([, d, m, y, start, price, free]) => ({ date: `${y}-${m}-${d}`, start, price: free ? "Free" : (price ?? null) }))
    .filter((row) => !seen.has(row.date + row.start) && seen.add(row.date + row.start));
}

function tbilisiDate(offsetDays: number): string {
  const day = new Date(Date.now() + offsetDays * 86_400_000);
  return day.toLocaleDateString("en-CA", { timeZone: "Asia/Tbilisi" }); // "2026-11-10"
}

// 1. Every card on every listing page
const cards = new Map<string, Card>();
for (const page of PAGES) {
  const html = await get(page);
  if (!html) {
    console.warn(`could not read ${page}`);
    continue;
  }
  for (const card of readCards(html)) cards.set(card.url, card);
  console.log(`${page}: ${cards.size} events so far`);
}

// 2. Only the ones at our places
const ours = [...cards.values()].filter((card) => VENUES[card.venue.toLowerCase()]);
const otherVenues = new Set([...cards.values()].filter((c) => !VENUES[c.venue.toLowerCase()]).map((c) => c.venue));

// 3. Their exact dates and times, from each event's own page
const today = tbilisiDate(0);
const lastDay = tbilisiDate(DAYS_AHEAD);
const events: PlaceEvent[] = [];
for (const card of ours) {
  const html = await get(card.url);
  const schedule = html ? readSchedule(html) : [];
  if (schedule.length === 0) console.warn(`no schedule found, left out: ${card.title} (${card.url})`);
  for (const row of schedule) {
    if (row.date < today || row.date > lastDay) continue;
    events.push({ placeId: VENUES[card.venue.toLowerCase()], title: card.title, category: card.category, ...row, url: card.url });
  }
}
events.sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));

// Every place ID must be real, or Spotly would show an event for a place it doesn't have
const known = new Set(places.map((p) => p.id));
const unknown = events.filter((e) => !known.has(e.placeId));
if (unknown.length) {
  console.error("VENUES points to place IDs we don't have:", [...new Set(unknown.map((e) => e.placeId))]);
  process.exit(1);
}

const file: EventsFile = { collectedAt: today, source: "yolo.ge", events };
writeFileSync(new URL("../data/events.json", import.meta.url), JSON.stringify(file, null, 2) + "\n");

console.log(`\n${events.length} events at our places, ${today} to ${lastDay}:`);
for (const e of events) console.log(`  ${e.date} ${e.start}  ${e.placeId}  ${e.title}  (${e.category}, ${e.price ?? "price unknown"})`);
console.log(`\nOther venues on yolo.ge (add to VENUES if one is ours):\n  ${[...otherVenues].sort().join(", ")}`);

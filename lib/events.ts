// Events at our places (concerts, jam sessions, DJ nights...), from data/events.json.
// That file is made by scripts/collect-events.ts (from yolo.ge), about once a week. An event is a bonus for a
// place that already fits, never the reason a place is in Spotly (CLAUDE.md, "Which places belong").

import eventsData from "../data/events.json" with { type: "json" };
import { tbilisiTime } from "./hours.ts";

export type PlaceEvent = {
  placeId: string;
  title: string;
  category: string; // yolo.ge's category: "Concerts", "Nightlife", "Theater"...
  date: string; // "2026-11-10" (Tbilisi)
  start: string; // "22:00"
  price: string | null; // "20 ₾", "Free", or null when the page doesn't say
  url: string; // where it came from: shown on the card, so people can check
};

export type EventsFile = { collectedAt: string; source: string; events: PlaceEvent[] };

export const allEvents: PlaceEvent[] = (eventsData as EventsFile).events;

/** An event that started this long ago still counts as "on now" (a concert, a jam session). */
const STILL_ON_MINUTES = 120;

/** "2026-11-10": the date in Tbilisi right now. */
export function tbilisiDateOf(now: Date): string {
  return now.toLocaleDateString("en-CA", { timeZone: "Asia/Tbilisi" });
}

function minutesOf(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/**
 * This place's event today that is still worth going to: it starts later today, or started less than two hours ago.
 * The earliest such one, or null.
 */
export function eventToday(placeId: string, now: Date, events: PlaceEvent[] = allEvents): PlaceEvent | null {
  const today = tbilisiDateOf(now);
  const { minutes } = tbilisiTime(now);
  return (
    events
      .filter((e) => e.placeId === placeId && e.date === today && minutesOf(e.start) > minutes - STILL_ON_MINUTES)
      .sort((a, b) => a.start.localeCompare(b.start))[0] ?? null
  );
}

/** "22:00 Jam Session Georgia (Concerts, 20 ₾)": one line for the AI and the card. */
export function describeEvent(event: PlaceEvent): string {
  const extra = [event.category, event.price].filter(Boolean).join(", ");
  return `${event.start} ${event.title}${extra ? ` (${extra})` : ""}`;
}

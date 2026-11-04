import type { Day, WeekHours } from "./places";

// Works out "Open now" / "Open till 00:00" from a place's opening hours.
//
// Two tricky parts:
// 1. Time zone: we always use Tbilisi time. Our server (Vercel) may run in another country.
// 2. Past midnight: "19:00–05:00" on Friday means open until 05:00 on *Saturday*.
//    So at 01:00 on Saturday we also have to look at Friday's hours.

export type OpenStatus = { isOpen: boolean; label: string };

const DAYS: Day[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]; // same order as Date.getDay()
const MINUTES_IN_DAY = 24 * 60;

// A time range in minutes since midnight, e.g. 09:00–23:00 → { start: 540, end: 1380 }.
// If it ends after midnight, `end` is bigger than 1440 (e.g. 19:00–05:00 → end = 1740).
type Range = { start: number; end: number };

/** Turns "09:00–23:00, ..." into ranges. Returns null if the hours are unknown. */
export function parseDayHours(text: string | null): Range[] | null {
  if (text === null) return null;
  if (text === "Closed") return [];
  if (text === "Open 24 hours") return [{ start: 0, end: MINUTES_IN_DAY }];

  const ranges: Range[] = [];
  for (const part of text.split(",")) {
    // The data uses an en dash "–", but accept a normal "-" too.
    const [from, to] = part.trim().split(/[–-]/);
    const start = toMinutes(from);
    let end = toMinutes(to);
    if (start === null || end === null) return null; // a format we don't understand → unknown
    if (end <= start) end += MINUTES_IN_DAY; // closes after midnight (or exactly at 00:00)
    ranges.push({ start, end });
  }
  return ranges;
}

/** Day of week and minutes since midnight, in Tbilisi. */
export function tbilisiTime(now: Date): { dayIndex: number; minutes: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Tbilisi",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const dayIndex = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  const minutes = Number(get("hour")) * 60 + Number(get("minute"));
  return { dayIndex, minutes };
}

/** "Open till 23:00", "Open 24 hours", "Opens at 09:00"... or null if we don't know the hours. */
export function getOpenStatus(hours: WeekHours | null, now: Date = new Date()): OpenStatus | null {
  if (!hours) return null;

  const { dayIndex, minutes } = tbilisiTime(now);
  const today = parseDayHours(hours[DAYS[dayIndex]]);
  const yesterday = parseDayHours(hours[DAYS[(dayIndex + 6) % 7]]);
  const tomorrow = parseDayHours(hours[DAYS[(dayIndex + 1) % 7]]);
  if (today === null) return null;

  // 1. Still open from yesterday's late-night range? (e.g. Friday 19:00–05:00, now Saturday 01:00)
  for (const range of yesterday ?? []) {
    if (minutes + MINUTES_IN_DAY < range.end) {
      return { isOpen: true, label: `Open till ${formatTime(range.end)}` };
    }
  }

  // 2. Open in one of today's ranges?
  for (const range of today) {
    if (range.start <= minutes && minutes < range.end) {
      if (range.start === 0 && range.end === MINUTES_IN_DAY) return { isOpen: true, label: "Open 24 hours" };
      return { isOpen: true, label: `Open till ${formatTime(range.end)}` };
    }
  }

  // 3. Closed now: when does it open next?
  const laterToday = today.find((range) => range.start > minutes);
  if (laterToday) return { isOpen: false, label: `Opens at ${formatTime(laterToday.start)}` };
  if (tomorrow && tomorrow.length > 0) {
    return { isOpen: false, label: `Opens tomorrow at ${formatTime(tomorrow[0].start)}` };
  }
  return { isOpen: false, label: "Closed today" };
}

/**
 * Minutes until the place closes, if it's open now. null = closed now or hours unknown;
 * Infinity = open 24 hours. Used to skip places that are about to close (lib/rules.ts).
 */
export function minutesUntilClose(hours: WeekHours | null, now: Date = new Date()): number | null {
  if (!hours) return null;
  const { dayIndex, minutes } = tbilisiTime(now);
  const today = parseDayHours(hours[DAYS[dayIndex]]);
  const yesterday = parseDayHours(hours[DAYS[(dayIndex + 6) % 7]]);
  for (const range of yesterday ?? []) {
    if (minutes + MINUTES_IN_DAY < range.end) return range.end - (minutes + MINUTES_IN_DAY);
  }
  for (const range of today ?? []) {
    if (range.start <= minutes && minutes < range.end) {
      if (range.start === 0 && range.end === MINUTES_IN_DAY) return Infinity;
      return range.end - minutes;
    }
  }
  return null;
}

// "09:30" → 570. Returns null for anything that isn't HH:MM.
function toMinutes(text: string | undefined): number | null {
  const match = text?.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

// 1740 → "05:00", 1440 → "00:00"
function formatTime(minutes: number): string {
  const m = minutes % MINUTES_IN_DAY;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

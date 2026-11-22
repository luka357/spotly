// Variety (PLAN-week.md, step 8): the browser remembers the last main places it was shown, so the same chip
// doesn't give the same place every visit. Only place ids, only in this browser (localStorage), sent with each
// message; the code skips them unless nothing else fits (lib/chat.ts). Nothing is stored on the server and
// nothing goes into the usage notes. It has nothing to do with ?notrack=1: it works the same either way.
// localStorage can be blocked (private mode): then the list is just empty and Spotly works as before.

export const RECENT_MAX = 5;
const KEY = "spotly-recent";

/** The list with this place added as the newest (moved to the end if it was there), keeping the last RECENT_MAX. */
export function addRecent(list: string[], placeId: string): string[] {
  return [...list.filter((id) => id !== placeId), placeId].slice(-RECENT_MAX);
}

/** Anything (from storage or the browser) → a list of at most RECENT_MAX place ids. Never trust what comes in. */
export function readRecentIds(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === "string" && id.length <= 100).slice(-RECENT_MAX) : [];
}

/** The last main places shown in this browser, oldest first. [] when storage is blocked or empty. */
export function loadRecent(): string[] {
  try {
    return readRecentIds(JSON.parse(localStorage.getItem(KEY) ?? "[]"));
  } catch {
    return [];
  }
}

/** Remember a main place that was just shown. Blocked storage: nothing is remembered, nothing breaks. */
export function rememberPick(placeId: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify(addRecent(loadRecent(), placeId)));
  } catch {
    // Full or blocked: not remembering is fine
  }
}

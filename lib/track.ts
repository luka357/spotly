// Browser side of the usage notes (server side: lib/usage-log.ts, app/api/event).
//
// visitId(): a random ID for this visit, kept while the tab is open (sessionStorage), so the messages and taps
// of one visit can be read together. It says nothing about who the person is.
// browserId(): a second random ID, kept in this browser for good (localStorage), so we can count who comes back
// on another day (decided 2026-11-15). Still no name: we see "the same browser came back", not who it is.
// A phone and a laptop count as two; private mode, cleared site data or an iPhone unused for 7 days = a new one.
// sendEvent(): tells the server about a tap. sendBeacon still delivers it when the tap opens Google Maps.
//
// Luka's own tests shouldn't mix in: opening the site once with ?notrack=1 switches the notes off in that browser
// for good (?notrack=0 switches them back on). Then visitId() is null, and nothing is sent.

let memoryId: string | null = null;
let memoryBrowserId: string | null = null;

// 20 or so random letters and digits, e.g. "k3x9q0w1m2zt5lb8r4c"
function randomId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/** Reads ?notrack=1 / ?notrack=0 from the address and remembers it in this browser. */
function readNoTrackSwitch() {
  try {
    const value = new URLSearchParams(location.search).get("notrack");
    if (value === "1") localStorage.setItem("spotly-notrack", "1");
    if (value === "0") localStorage.removeItem("spotly-notrack");
  } catch {
    // Storage blocked: nothing to remember
  }
}

function isSwitchedOff(): boolean {
  readNoTrackSwitch(); // checked every time, so even the very first message of a visit respects it
  try {
    return localStorage.getItem("spotly-notrack") === "1";
  } catch {
    return false;
  }
}

/** This visit's random ID, or null when usage notes are switched off in this browser. */
export function visitId(): string | null {
  if (isSwitchedOff()) return null;
  try {
    const saved = sessionStorage.getItem("spotly-visit");
    if (saved) return saved;
    const fresh = randomId();
    sessionStorage.setItem("spotly-visit", fresh);
    return fresh;
  } catch {
    // Private mode or blocked storage: one ID for as long as the page is open
    memoryId ??= randomId();
    return memoryId;
  }
}

/** This browser's random ID (the same on every visit), or null when usage notes are switched off. */
export function browserId(): string | null {
  if (isSwitchedOff()) return null;
  try {
    const saved = localStorage.getItem("spotly-browser");
    if (saved) return saved;
    const fresh = randomId();
    localStorage.setItem("spotly-browser", fresh);
    return fresh;
  } catch {
    memoryBrowserId ??= randomId();
    return memoryBrowserId;
  }
}

export function sendEvent(event: Record<string, unknown>) {
  const visit = visitId();
  if (!visit) return;
  try {
    const body = JSON.stringify({ visit, browser: browserId(), ...event });
    const blob = new Blob([body], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/event", blob)) {
      fetch("/api/event", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
    }
  } catch {
    // Usage notes must never break the app
  }
}

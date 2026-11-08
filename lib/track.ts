// Browser side of the usage notes (server side: lib/usage-log.ts, app/api/event).
//
// visitId(): a random ID for this visit, kept while the tab is open (sessionStorage), so the messages and taps
// of one visit can be read together. It says nothing about who the person is.
// track(): tells the server about a tap. sendBeacon still delivers it when the tap opens Google Maps.

let memoryId: string | null = null;

// 20 or so random letters and digits, e.g. "k3x9q0w1m2zt5lb8r4c"
function randomId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export function visitId(): string {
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

export function sendEvent(event: Record<string, unknown>) {
  try {
    const body = JSON.stringify({ visit: visitId(), ...event });
    const blob = new Blob([body], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/event", blob)) {
      fetch("/api/event", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
    }
  } catch {
    // Usage notes must never break the app
  }
}

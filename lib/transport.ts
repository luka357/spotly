// How the user will go, and how far that's fine (PLAN-week.md, step 3).
// Straight-line km (lib/distance.ts), not road km: the real way is longer. These are FIRST GUESSES, to be tested:
// change them here, nowhere else.

export type Transport = "foot" | "bus" | "taxi" | "car";

export const MAX_KM: Record<Transport, number> = {
  foot: 1.5,
  bus: 4,
  taxi: 7,
  car: 10,
};

// The user tapped "Skip" (or didn't answer): use the taxi distance
export const SKIP_TRANSPORT: Transport = "taxi";

/** The farthest a place may be for this way of going. No answer / Skip → taxi. */
export function maxKmFor(transport: Transport | null | undefined): number {
  return MAX_KM[transport ?? SKIP_TRANSPORT];
}

/** Anything from outside (the browser) → a known transport, or null. Never trust what comes in. */
export function readTransport(raw: unknown): Transport | null {
  return typeof raw === "string" && Object.hasOwn(MAX_KM, raw) ? (raw as Transport) : null;
}

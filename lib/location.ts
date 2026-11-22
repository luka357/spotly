// Where the user is (PLAN-week.md, step 6): GPS first, these area buttons (START_AREAS) when GPS is denied, slow or failing.
// One central point per area, each checked on OpenStreetMap (22 Nov). Together they cover 53 of our 60 places
// within 2 km; the other 7 (Dighomi, Tbilisi Sea...) are reached by the taxi distance.
//
// Privacy: the point is used for one answer only. The browser keeps it in page memory (never localStorage or
// sessionStorage); the server reads it here, uses it, and forgets it (not in the usage notes, not in Supabase).

import { distanceKm, type Point } from "./distance.ts";

export type StartArea = { id: string; name: string } & Point;

export const START_AREAS: StartArea[] = [
  { id: "old-town", name: "Old Town", lat: 41.6899, lng: 44.8091 }, // Vakhtang Gorgasali Square (Meidani)
  { id: "rustaveli", name: "Rustaveli", lat: 41.6934, lng: 44.8015 }, // Freedom Square
  { id: "vera", name: "Vera", lat: 41.704, lng: 44.783 }, // Vasil Barnov Street
  { id: "vake", name: "Vake", lat: 41.7095, lng: 44.765 }, // Ilia Chavchavadze Avenue
  { id: "saburtalo", name: "Saburtalo", lat: 41.7255, lng: 44.756 }, // Alexander Kazbegi Avenue
  { id: "marjanishvili", name: "Marjanishvili", lat: 41.7094, lng: 44.7975 }, // Marjanishvili Square
];

// A point farther than this from the centre isn't in Tbilisi (or GPS is wrong): use the area buttons instead
export const TBILISI_CENTER: Point = { lat: 41.6934, lng: 44.8015 }; // Freedom Square
export const MAX_KM_FROM_CENTER = 25;

export function isInTbilisi(point: Point): boolean {
  return distanceKm(TBILISI_CENTER, point) <= MAX_KM_FROM_CENTER;
}

/** Anything from outside (the browser) → a point in Tbilisi, or null. Never trust what comes in. */
export function readFrom(raw: unknown): Point | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { lat, lng } = raw as Record<string, unknown>;
  if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const point = { lat, lng };
  return isInTbilisi(point) ? point : null;
}

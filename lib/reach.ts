// Layer 1, "not too far" (PLAN-week.md, step 4). Runs AFTER the other must-haves (open now, budget, weather,
// not shown recently): it only ever chooses among places that already passed them, never skips one of them
// to find a closer place.
//
// No location (until step 6, or the user said no) → no distance filter: Spotly works exactly like before.

import { distanceKm, type Point } from "./distance.ts";
import { compareTies, distanceBandKm, type RankedPlace } from "./rules.ts";
import { maxKmFor, type Transport } from "./transport.ts";

export type Reach = {
  from: Point; // where the user is (used for this one answer only, never stored)
  transport: Transport | null; // null = Skip → taxi distance
};

// Nothing within the limit → try a bit farther: ×1.5, then ×2. Still nothing → the closest place.
export const WIDEN_STEPS = [1, 1.5, 2];

/**
 * Places within reach. Widens when nothing is left (see WIDEN_STEPS). Places that fit equally well are then put
 * closer-first, in distance bands from the limit really used (widened or not; Skip = taxi): lib/rules.ts compareTies.
 */
export function withinReach(ranked: RankedPlace[], reach: Reach | null | undefined): RankedPlace[] {
  if (!reach || ranked.length === 0) return ranked;
  const limit = maxKmFor(reach.transport);
  const far = (r: RankedPlace) => distanceKm(reach.from, r.place);
  for (const step of WIDEN_STEPS) {
    const inside = ranked.filter((r) => far(r) <= limit * step);
    const distance = { from: reach.from, bandKm: distanceBandKm(limit * step) };
    if (inside.length > 0) return inside.sort((a, b) => b.score - a.score || compareTies(a.place, b.place, distance));
  }
  const closest = ranked.reduce((best, r) => (far(r) < far(best) ? r : best));
  return [closest];
}

/** The distance to show when the place is beyond the limit (we widened), rounded to 0.1 km; null when it's within. */
export function widenedKm(place: Point, reach: Reach | null | undefined): number | null {
  if (!reach) return null;
  const km = distanceKm(reach.from, place);
  return km > maxKmFor(reach.transport) ? Math.round(km * 10) / 10 : null;
}

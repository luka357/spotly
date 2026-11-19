// Straight-line ("as the crow flies") distance between two points on the map, for the distance limits of
// PLAN-week.md (step 2). Haversine formula: treats the Earth as a ball. Over a city it's within ~0.5% of
// what map tools measure, which is far closer than we need (the limits themselves are first guesses).

export type Point = { lat: number; lng: number };

const EARTH_RADIUS_KM = 6371; // the Earth's average radius

/** Distance between two points in km (not rounded). */
export function distanceKm(a: Point, b: Point): number {
  const toRadians = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toRadians;
  const dLng = (b.lng - a.lng) * toRadians;
  // How far apart the two points are on the ball, as a number from 0 (same point) to 1 (opposite sides)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toRadians) * Math.cos(b.lat * toRadians) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(h));
}

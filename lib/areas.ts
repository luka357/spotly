import type { Place } from "./places.ts";

// Which part of Tbilisi a place is in, worked out from its coordinates (41 of 58 places have no `district` from Google).
// It's only rough: the part of town whose middle is nearest. Nothing here is written into places.json.

export const AREAS = [
  "Vake", "Saburtalo", "Vera", "Mtatsminda", "Old Tbilisi", "Avlabari", "Chughureti", "Didube", "Dighomi", "Lisi", "Isani",
] as const;
export type Area = (typeof AREAS)[number];

// The rough middle of each part of town [latitude, longitude]
const CENTERS: Record<Area, [number, number]> = {
  Vake: [41.7085, 44.7625],
  Saburtalo: [41.7275, 44.7555],
  Vera: [41.7095, 44.785],
  Mtatsminda: [41.6975, 44.793],
  "Old Tbilisi": [41.6905, 44.808],
  Avlabari: [41.6925, 44.8195],
  Chughureti: [41.7115, 44.8005],
  Didube: [41.7465, 44.781],
  Dighomi: [41.7705, 44.77],
  Lisi: [41.7425, 44.7345],
  Isani: [41.6945, 44.8555],
};

// Where nearest-middle gets it wrong, by a park or a river bend
const CORRECTIONS: Record<string, Area> = {
  "dedaena-bar": "Chughureti", // Google lists Dedaena Park under Chughureti
  "ishvi-brewery-beer-garden": "Chughureti", // Mushtaidi Garden
};

/** Google's district if it's one of ours, otherwise the part of town nearest to the place's coordinates. */
export function areaOf(place: Pick<Place, "id" | "lat" | "lng" | "district">): Area {
  if (CORRECTIONS[place.id]) return CORRECTIONS[place.id];
  if (place.district === "Abanotubani") return "Old Tbilisi";
  const known = AREAS.find((area) => area === place.district);
  if (known) return known;

  let best: Area = "Vake";
  let bestDistance = Infinity;
  for (const area of AREAS) {
    const [lat, lng] = CENTERS[area];
    // Good enough for one city: a degree of longitude is about 0.75 of a degree of latitude here
    const distance = (lat - place.lat) ** 2 + ((lng - place.lng) * 0.75) ** 2;
    if (distance < bestDistance) {
      best = area;
      bestDistance = distance;
    }
  }
  return best;
}

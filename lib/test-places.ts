import type { Place } from "./places.ts";

// Fake places for tests: only the fields a test cares about are set, the rest get defaults.
export function makePlace(id: string, fields: Partial<Place> = {}): Place {
  return {
    id, name: id, category: "Cafe", district: null, address: "", lat: 0, lng: 0, mapsUrl: "",
    rating: 4.5, reviewCount: 100, priceLevel: null, hours: null, busyPattern: "", amenities: [], photos: [],
    setting: "indoor", occasions: ["friends"], vibe: "moderate", view: false, dirtPath: false,
    goodInEvening: false, summary: "", pros: [], cons: [], collectedAt: "",
    ...fields,
  };
}

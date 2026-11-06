import type { Place } from "./places.ts";

// Fake places for tests: only the fields a test cares about are set, the rest get defaults.
// Test places are open around the clock unless a test says otherwise (unknown hours are never suggested).
const OPEN_ALL_DAY = { mon: "Open 24 hours", tue: "Open 24 hours", wed: "Open 24 hours", thu: "Open 24 hours", fri: "Open 24 hours", sat: "Open 24 hours", sun: "Open 24 hours" };

export function makePlace(id: string, fields: Partial<Place> = {}): Place {
  return {
    id, name: id, category: "Cafe", kind: "cafe", district: null, address: "", lat: 0, lng: 0, mapsUrl: "",
    rating: 4.5, reviewCount: 100, priceLevel: null, hours: OPEN_ALL_DAY, busyPattern: "", amenities: [], photos: [],
    setting: "indoor", occasions: ["friends"], vibe: "moderate", view: false, dirtPath: false,
    goodInEvening: false, summary: "", pros: [], cons: [], collectedAt: "",
    ...fields,
  };
}

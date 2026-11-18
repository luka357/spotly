import placesData from "../data/places.json" with { type: "json" };
import { finalOccasions, type Kind, type Occasion } from "./occasions.ts";

export type Day = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

// Opening hours per day, e.g. "09:00–23:00", "19:00–05:00" (closes after midnight),
// "08:00–11:00, 13:00–00:00" (two ranges), "Open 24 hours", "Closed", or null (unknown).
export type WeekHours = Record<Day, string | null>;

// The shape of one place in data/places.json.
// `| null` means the field can be empty (we didn't find that info for every place).
export type Place = {
  id: string;
  name: string;
  category: string;
  district: string | null;
  address: string;
  lat: number;
  lng: number;
  mapsUrl: string;
  rating: number;
  reviewCount: number;
  priceLevel: string | null;
  hours: WeekHours | null;
  // Where the hours come from when it isn't Google (e.g. Luka's own knowledge for Fabrika)
  hoursNote?: string;
  busyPattern: string | null;
  amenities: string[];
  // Power sockets for a laptop: only on the work places + Cafe Stamba (web search, 16 Nov). "unknown" = not checked.
  // Card info only: never used for ranking, scoring or the AI prompt.
  outlets?: "yes" | "no" | "unknown";
  photos: string[];
  setting: "indoor" | "outdoor" | "both";
  kind: Kind; // what sort of place it is: decides which occasions it can have (lib/occasions.ts)
  occasions: Occasion[]; // after `places` below: the final ones
  vibe: "calm" | "moderate" | "lively";
  view: boolean;
  dirtPath: boolean;
  goodInEvening: boolean;
  summary: string;
  pros: string[];
  cons: string[];
  collectedAt: string;
  // When the latest reviews are clearly worse than the rating says, one honest English sentence from those reviews.
  // The card always shows it, so people know before they go.
  recentReviews?: string;
  // What Google lists under "Offerings", e.g. "beer", "cocktails", "wine", "food" (only some places have it).
  // "food" is also set where the place's own summary names its food (a full menu, grill dishes, brunch).
  offers?: string[];
  // Big spaces with several venues inside (Fabrika, Zeche, Wine Factory), from their official sites or Google Maps
  spots?: { name: string; kind: string }[];
};

// JSON files are typed loosely by TypeScript, so we tell it what's inside.
// Every place with its final occasions: marks ∩ what its kind allows + exceptions
export const places: Place[] = (placesData as Place[]).map((place) => ({ ...place, occasions: finalOccasions(place) }));

export function getPlace(id: string): Place | undefined {
  return places.find((place) => place.id === id);
}

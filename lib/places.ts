import placesData from "@/data/places.json";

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
  hours: Record<"mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun", string> | null;
  busyPattern: string;
  amenities: string[];
  photos: string[];
  setting: "indoor" | "outdoor" | "both";
  occasions: ("work" | "friends" | "date" | "relax" | "fun")[];
  vibe: "calm" | "moderate" | "lively";
  view: boolean;
  dirtPath: boolean;
  goodInEvening: boolean;
  summary: string;
  pros: string[];
  cons: string[];
  collectedAt: string;
};

// JSON files are typed loosely by TypeScript, so we tell it what's inside.
export const places = placesData as Place[];

export function getPlace(id: string): Place | undefined {
  return places.find((place) => place.id === id);
}

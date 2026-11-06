import overrides from "../data/occasion-overrides.json" with { type: "json" };

// One system for which kind of place fits which occasion (Luka, 2026-11-06).
// A place's final occasions = what's marked on it in places.json, kept only if its kind allows them,
// plus any exception in data/occasion-overrides.json (each one says why).

export const OCCASIONS = ["work", "friends", "date", "relax", "fun"] as const;
export type Occasion = (typeof OCCASIONS)[number];

export const KINDS = ["cafe", "restaurant", "bar", "hangout", "park", "viewpoint", "games", "sport", "amusement"] as const;
export type Kind = (typeof KINDS)[number];

// What each occasion means. The AI gets these too (lib/ai.ts).
export const OCCASION_MEANING: Record<Occasion, string> = {
  date: "two people, talking face to face",
  fun: "an activity or lively entertainment",
  relax: "calm",
  work: "a laptop, sitting for a long time",
  friends: "a group",
};

export const ALLOWED_OCCASIONS: Record<Kind, readonly Occasion[]> = {
  cafe: ["work", "friends", "date", "relax", "fun"],
  restaurant: ["friends", "date", "relax", "fun"],
  bar: ["friends", "date", "relax", "fun"],
  hangout: ["friends", "date", "relax", "fun"],
  park: ["friends", "date", "relax", "fun"],
  viewpoint: ["friends", "date", "relax", "fun"],
  amusement: ["friends", "date", "relax", "fun"],
  games: ["friends", "fun"],
  sport: ["friends", "fun"],
};

export type OccasionOverride = { id: string; add: Occasion[]; reason: string };
export const OCCASION_OVERRIDES = overrides as OccasionOverride[];

/** The occasions a place really counts for: its marks that its kind allows, plus its exceptions. */
export function finalOccasions(place: { id: string; kind: Kind; occasions: readonly Occasion[] }): Occasion[] {
  const allowed = place.occasions.filter((occasion) => ALLOWED_OCCASIONS[place.kind].includes(occasion));
  const added = OCCASION_OVERRIDES.filter((o) => o.id === place.id).flatMap((o) => o.add);
  return [...new Set([...allowed, ...added])];
}

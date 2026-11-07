import overrides from "../data/occasion-overrides.json" with { type: "json" };
import scoreOverrides from "../data/occasion-scores.json" with { type: "json" };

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

// ---------- How WELL a place fits an occasion: 0 to 3 (Luka, 2026-11-07) ----------
// "Good for a date" isn't yes/no: a calm, pretty cafe is a better date than a park you walk through.
// The score only decides when the user didn't say what they want to DO. "A walk on a date" → parks first,
// and the score only picks the best park (lib/rules.ts, lib/chat.ts).
//
// Score = the kind's starting score + the place's own facts (vibe, view), kept between 0 and 3.
// A place that isn't marked for the occasion gets 0. Exceptions: data/occasion-scores.json, each with its reason.

// The starting score of each kind for each occasion
export const KIND_SCORES: Record<Occasion, Record<Kind, number>> = {
  // talking face to face: places where you sit down together come first
  date: { cafe: 2, restaurant: 2, bar: 2, hangout: 2, park: 1, viewpoint: 1, amusement: 1, games: 1, sport: 0 },
  // a group: bars, big hangouts and things to play
  friends: { cafe: 1, restaurant: 2, bar: 3, hangout: 3, park: 1, viewpoint: 1, amusement: 2, games: 3, sport: 3 },
  // calm: green and quiet places
  relax: { cafe: 2, restaurant: 2, bar: 1, hangout: 0, park: 3, viewpoint: 3, amusement: 0, games: 0, sport: 0 },
  // a laptop for hours: cafes
  work: { cafe: 2, restaurant: 0, bar: 0, hangout: 0, park: 0, viewpoint: 0, amusement: 0, games: 0, sport: 0 },
  // something to do, lively
  fun: { cafe: 0, restaurant: 1, bar: 2, hangout: 3, park: 1, viewpoint: 1, amusement: 3, games: 3, sport: 3 },
};

// Places where you sit down: a view makes a date or a calm evening there nicer
const SITTING_KINDS: readonly Kind[] = ["cafe", "restaurant", "bar"];

type ScoreFacts = {
  id: string;
  kind: Kind;
  occasions: readonly Occasion[];
  vibe: "calm" | "moderate" | "lively";
  view: boolean;
  amenities: readonly string[];
};

export type ScoreOverride = { id: string; occasion: Occasion; score: number; reason: string };
export const SCORE_OVERRIDES = scoreOverrides as ScoreOverride[];

/** How well a place fits an occasion, 0 (not at all) to 3 (just right). */
export function occasionScore(place: ScoreFacts, occasion: Occasion): number {
  const override = SCORE_OVERRIDES.find((o) => o.id === place.id && o.occasion === occasion);
  if (override) return override.score;
  if (!place.occasions.includes(occasion)) return 0;

  let score = KIND_SCORES[occasion][place.kind];
  const calm = place.vibe === "calm";
  const lively = place.vibe === "lively";
  if (occasion === "date") score += (calm ? 1 : 0) - (lively ? 1 : 0) + (place.view && SITTING_KINDS.includes(place.kind) ? 1 : 0);
  if (occasion === "friends" || occasion === "fun") score += (lively ? 1 : 0) - (calm ? 1 : 0);
  if (occasion === "relax") score += (calm ? 1 : 0) - (lively ? 2 : 0) + (place.view ? 1 : 0);
  if (occasion === "work") score += (place.amenities.some((a) => /laptop|wi-?fi/i.test(a)) ? 1 : 0) - (lively ? 1 : 0);
  return Math.max(0, Math.min(3, score));
}

import { areaOf, type Area } from "./areas.ts";
import { distanceKm, type Point } from "./distance.ts";
import { getBudget } from "./budget.ts";
import { eventToday, type PlaceEvent } from "./events.ts";
import { getOpenStatus, minutesUntilClose, tbilisiTime, type OpenStatus } from "./hours.ts";
import { occasionScore } from "./occasions.ts";
import type { Place } from "./places.ts";

// A place that closes sooner than this is skipped: by the time you get there, it's closing.
const MIN_MINUTES_BEFORE_CLOSING = 60;

// Plain rules that pick candidate places. The AI never invents places:
// it only gets the top few results of rankPlaces() and chooses among them.

/** What the user wants. Later the AI fills this in from the conversation. Every field is optional. */
export type Preferences = {
  occasion?: Place["occasions"][number]; // "work" | "friends" | "date" | "relax" | "fun"
  vibe?: Place["vibe"]; // "calm" | "moderate" | "lively"
  setting?: "indoor" | "outdoor";
  wantsView?: boolean;
  wantsFood?: boolean;
  wantsDrinks?: boolean; // the user wants a drink (beer, wine, cocktails): drinking is the point of going
  lowBudget?: boolean; // the user said money is tight ("something cheap", "not expensive")
  area?: Area; // the user named a part of the city
  // What the user said they want to DO there ("a walk", "coffee", "board games"). It beats the occasion:
  // a walk on a date → parks, even though a cafe is the usual date; board games on a date → yes, why not.
  activity?: Activity;
  wantsEvent?: boolean; // "somewhere with something on tonight", "live music", "a concert": places with an event today first
  excludeIds?: string[]; // places already shown ("Show another")
};

// Things to do that point to a kind of place. Food and drinks have their own fields (wantsFood, wantsDrinks).
export const ACTIVITIES = ["coffee", "walk", "games", "sport"] as const;
export type Activity = (typeof ACTIVITIES)[number];
// What they want to do AFTER the first place ("coffee and then a walk"): Spotly finds the nearest one (lib/chat.ts)
export const AFTER_ACTIVITIES = ["coffee", "food", "drinks", "walk", "games", "sport"] as const;
export type AfterActivity = (typeof AFTER_ACTIVITIES)[number];

/** Can you do this there? Only from facts in places.json (kind, food, drinks). */
export function fitsActivity(place: Place, activity: AfterActivity): boolean {
  switch (activity) {
    case "coffee":
      return place.kind === "cafe";
    case "walk":
      return place.kind === "park" || place.kind === "viewpoint" || place.kind === "amusement";
    case "games":
      return place.kind === "games";
    case "sport":
      return place.kind === "sport";
    case "food":
      return servesFood(place);
    case "drinks":
      return servesDrinks(place);
  }
}

/**
 * Keeps the places that fit the occasion best (Luka, 2026-11-07): if a 3 is open, the 2s and 3s stay and the
 * 0s and 1s go, so a date gets a calm cafe before a park. If nothing fits well, everything stays.
 */
export function bestForOccasion(ranked: RankedPlace[], occasion: Preferences["occasion"]): RankedPlace[] {
  if (!occasion || ranked.length === 0) return ranked;
  const scores = ranked.map((r) => occasionScore(r.place, occasion));
  const best = Math.max(...scores);
  return ranked.filter((_, i) => scores[i] >= best - 1);
}

/** The weather right now, simplified. Section 3 fills this in from Open-Meteo. */
export type WeatherNow = {
  isRaining: boolean;
  isWindy: boolean; // strong wind
  isSunnyAndWarm: boolean;
  rainedInLast48h: boolean;
};

export type Conditions = {
  now: Date;
  weather?: WeatherNow; // if missing, weather rules are skipped
  dark?: boolean; // the sun is down right now (from the real sunset; if missing, evening hours count as dark)
  events?: PlaceEvent[]; // tests pass their own; otherwise data/events.json
};

export type RankedPlace = {
  place: Place;
  score: number;
  reasons: string[]; // why it fits: rules that matched (the AI uses these for "Why this place")
  warnings: string[]; // honest "good to know" notes
  openStatus: OpenStatus | null;
};

/** Filters out places that don't fit, scores the rest, best first. */
export function rankPlaces(places: Place[], prefs: Preferences, conditions: Conditions): RankedPlace[] {
  const results: RankedPlace[] = [];

  for (const place of places) {
    const openStatus = getOpenStatus(place.hours, conditions.now);
    if (!passesFilters(place, prefs, conditions, openStatus)) continue;
    results.push({ ...scorePlace(place, prefs, conditions), openStatus });
  }

  // Best fit first; places that fit equally well are ordered by the tie-breakers below. Closer-first needs the
  // user's location and distance limit: withinReach() (lib/reach.ts) re-sorts with them.
  return results.sort((a, b) => b.score - a.score || compareTies(a.place, b.place));
}

// ---------- Tie-breakers (layer 4, PLAN-week.md step 5): only between places that fit equally well ----------

// A rating only counts with more reviews than this: 4.9 from a handful of people says little
export const MIN_REVIEWS_FOR_RATING = 50;
// Distances are compared in bands: the distance limit used for this request ÷ 3 (foot 1.5 km → 0.5 km bands,
// taxi 7 km → ~2.33 km). Places in the same band count as "equally close", so the rating can decide.
// A taxi user doesn't care about 400 m more; someone on foot does.
export const BANDS_PER_LIMIT = 3;

/** The band size for a distance limit (the one really used, widened or not). */
export function distanceBandKm(limitKm: number): number {
  return limitKm / BANDS_PER_LIMIT;
}

/**
 * Order of two places that fit equally well (negative = a first):
 *   1. closer first, in bands of `distance.bandKm` (only with a location: see withinReach in lib/reach.ts)
 *   2. places with more than MIN_REVIEWS_FOR_RATING reviews, highest rating first
 *   3. then places with fewer reviews: never ranked by rating, never removed
 *   4. the id, so the same input always gives the same order
 */
export function compareTies(a: Place, b: Place, distance?: { from: Point; bandKm: number }): number {
  if (distance) {
    const band = (place: Place) => Math.floor(distanceKm(distance.from, place) / distance.bandKm);
    const byDistance = band(a) - band(b);
    if (byDistance !== 0) return byDistance;
  }
  const rated = (place: Place) => place.reviewCount > MIN_REVIEWS_FOR_RATING;
  if (rated(a) !== rated(b)) return rated(a) ? -1 : 1;
  if (rated(a) && a.rating !== b.rating) return b.rating - a.rating;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

// ---------- Filter: is this place possible at all? ----------

function passesFilters(place: Place, prefs: Preferences, conditions: Conditions, openStatus: OpenStatus | null): boolean {
  // Already shown → skip ("Show another")
  if (prefs.excludeIds?.includes(place.id)) return false;

  // Strict on hours (Luka, 2026-11-04): sending someone to a closed door is the worst thing Spotly can do.
  // Unknown hours → we can't promise it's open → not suggested. Closing within the hour → not worth the trip.
  if (!openStatus || !openStatus.isOpen) return false;
  const minutesLeft = minutesUntilClose(place.hours, conditions.now);
  if (minutesLeft !== null && minutesLeft < MIN_MINUTES_BEFORE_CLOSING) return false;

  // Rain or strong wind → no outdoor-only places
  const badWeather = conditions.weather?.isRaining || conditions.weather?.isWindy;
  if (badWeather && place.setting === "outdoor") return false;

  // Late at night → no parks, lakes or viewpoints: Google lists many as "Open 24 hours", but a walk there
  // at 3 a.m. isn't a good tip. Outdoor bars have real hours, so they stay.
  const neverCloses = openStatus.label === "Open 24 hours";
  if (isLateNight(conditions.now) && place.setting === "outdoor" && neverCloses) return false;

  // Dark outside → no outdoor places that are only nice in daylight (a waterfall, a nature park)
  const dark = conditions.dark ?? isEvening(conditions.now);
  if (dark && place.setting === "outdoor" && !place.goodInEvening) return false;

  // Said what they want to do → only places where you can do it. That beats the occasion rule below.
  if (prefs.activity && !fitsActivity(place, prefs.activity)) return false;

  // Wrong kind of outing (e.g. asked for "work", place isn't good for work). Not when they said what they
  // want to do: a couple who wants board games gets board games.
  if (prefs.occasion && !prefs.activity && !place.occasions.includes(prefs.occasion)) return false;

  // Asked for inside / outside: "both" fits either
  if (prefs.setting === "indoor" && place.setting === "outdoor") return false;
  if (prefs.setting === "outdoor" && place.setting === "indoor") return false;

  // Wants a drink → only places where drinking is the point (bars, pubs, beer gardens, wine places,
  // big hangout spaces). A billiard club that also sells beer doesn't count.
  // Wanting food too opens this up: a restaurant serves wine with dinner.
  if (prefs.wantsDrinks && !prefs.wantsFood && !servesDrinks(place)) return false;

  // Named a part of the city → only there
  if (prefs.area && areaOf(place) !== prefs.area) return false;

  // Wants to eat → only places that serve food
  if (prefs.wantsFood && !servesFood(place)) return false;

  // Money is tight → no pricey places. Places with an unknown price stay (scored a bit lower).
  if (prefs.lowBudget && getBudget(place)?.level === "pricey") return false;

  return true;
}

// ---------- Score: how well does it fit? ----------

const POINTS = {
  occasionPerStep: 2, // per step of the 0–3 occasion score
  vibeMatch: 3,
  vibeOpposite: -2, // asked calm, got lively (or the other way round)
  view: 3,
  food: 3,
  sunnyOutdoor: 2,
  sunnyView: 1,
  evening: 2,
  mudAfterRain: -3,
  lowBudgetFree: 3, // money is tight and the place is free
  lowBudgetCheap: 2,
  lowBudgetUnknown: -1, // we don't know the price: a bit lower, not out
  event: 8, // they want something on tonight and this place has it: beats most other wishes, but not the filters
};

function scorePlace(place: Place, prefs: Preferences, conditions: Conditions) {
  let score = 0;
  const reasons: string[] = [];
  const warnings: string[] = [];
  const weather = conditions.weather;

  // The score only measures how well the place fits. The rating is a tie-breaker (compareTies), not part of it.

  // How well it fits the occasion, 0–3 (lib/occasions.ts)
  if (prefs.occasion) score += occasionScore(place, prefs.occasion) * POINTS.occasionPerStep;

  if (prefs.vibe) {
    if (place.vibe === prefs.vibe) {
      score += POINTS.vibeMatch;
      reasons.push(`${place.vibe} vibe, like you asked`);
    } else if (place.vibe !== "moderate" && prefs.vibe !== "moderate") {
      score += POINTS.vibeOpposite;
    }
  }

  if (prefs.wantsView && place.view) {
    score += POINTS.view;
    reasons.push("has a nice view");
  }

  if (prefs.wantsFood && servesFood(place)) {
    score += POINTS.food;
    reasons.push("serves food");
  }

  if (weather?.isSunnyAndWarm) {
    if (place.setting !== "indoor") {
      score += POINTS.sunnyOutdoor;
      reasons.push("sit outside in the sun");
    }
    if (place.view) {
      score += POINTS.sunnyView;
      if (!prefs.wantsView) reasons.push("the view is best on a clear day");
    }
  }

  if (isEvening(conditions.now) && place.goodInEvening) {
    score += POINTS.evening;
    reasons.push("good in the evening");
  }

  if (prefs.lowBudget) {
    const level = getBudget(place)?.level;
    if (level === "free") {
      score += POINTS.lowBudgetFree;
      reasons.push("free");
    } else if (level === "cheap") {
      score += POINTS.lowBudgetCheap;
      reasons.push("budget-friendly");
    } else if (!level) {
      score += POINTS.lowBudgetUnknown;
    }
  }

  if (prefs.wantsEvent) {
    const event = eventToday(place.id, conditions.now, conditions.events);
    if (event) {
      score += POINTS.event;
      reasons.push(`event today: ${event.start} ${event.title}`);
    }
  }

  if (weather?.rainedInLast48h && place.dirtPath) {
    score += POINTS.mudAfterRain;
    warnings.push("it rained recently, so some paths may be muddy");
  }

  return { place, score: Math.round(score * 10) / 10, reasons, warnings };
}

/** A place you go to for drinks: a bar-type category, or Google lists beer/cocktails/wine for it. Exported for tests. */
export function servesDrinks(place: Place): boolean {
  if (place.kind === "bar") return true; // e.g. Cloud 9: Google calls it a "Cafe", but it's a rooftop bar
  if (/\b(bar|pub|beer|wine|brewery|cocktail|lounge)/i.test(place.category)) return true;
  return (place.offers ?? []).some((o) => o === "beer" || o === "cocktails" || o === "wine");
}

/** Only facts from places.json: restaurant category, a food amenity, or Google lists "food" for it. */
export function servesFood(place: Place): boolean {
  return (
    place.category.toLowerCase().includes("restaurant") ||
    place.amenities.some((a) => a === "restaurant" || a === "late-night food") ||
    (place.offers ?? []).includes("food")
  );
}

// Late night in Tbilisi: from LATE_NIGHT_FROM until LATE_NIGHT_UNTIL (a walk in Rike Park at 23:00 is still normal).
const LATE_NIGHT_FROM = 0; // 00:00
const LATE_NIGHT_UNTIL = 6 * 60; // 06:00

/** Late night in Tbilisi (00:00–06:00): no outdoor places that never close. */
export function isLateNight(now: Date): boolean {
  const { minutes } = tbilisiTime(now);
  return minutes >= LATE_NIGHT_FROM && minutes < LATE_NIGHT_UNTIL;
}

/** Evening in Tbilisi: from 18:00 until 05:00. */
export function isEvening(now: Date): boolean {
  const { minutes } = tbilisiTime(now);
  return minutes >= 18 * 60 || minutes < 5 * 60;
}

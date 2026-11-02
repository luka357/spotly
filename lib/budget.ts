import budgetData from "../data/budget.json" with { type: "json" };
import type { Place } from "./places.ts";

// How much a place costs, per person, from two sources:
//   1. `priceLevel` in places.json: Google Maps' "price per person" (e.g. "10–20 ₾", "100 ₾+")
//   2. data/budget.json: for places without a Google price, from menu photos, reviews, or Luka himself.
//      Every entry says where it came from, so we never show a price we made up.

export type BudgetLevel = "free" | "cheap" | "mid" | "pricey";

export type Budget = {
  level: BudgetLevel;
  perPerson: { min: number; max: number | null } | null; // in ₾; max null = "and more" (e.g. "100 ₾+")
  note: string | null; // what the price is for, e.g. "a cocktail or a glass of wine"
  source: "google" | "menu" | "reviews" | "luka";
};

// Levels by the middle of the per-person range (Luka, 2026-11-03: 20–50 ₾ isn't expensive).
const CHEAP_BELOW = 30; // middle under 30 ₾ → cheap
const MID_UP_TO = 70; // middle 30–70 ₾ → mid; above → pricey

type BudgetEntry = {
  level?: BudgetLevel;
  min?: number;
  max?: number | null;
  note?: string;
  source: Budget["source"];
  quote?: string; // the words in the source this is based on (for us, not shown)
};
const entries = budgetData as Record<string, BudgetEntry>;

/** The place's budget, or null if no source tells us. */
export function getBudget(place: Place): Budget | null {
  const entry = entries[place.id];
  if (entry) {
    const perPerson = entry.min !== undefined ? { min: entry.min, max: entry.max ?? null } : null;
    const level = entry.level ?? (perPerson ? levelFor(perPerson) : null);
    if (!level) return null;
    return { level, perPerson, note: entry.note ?? null, source: entry.source };
  }

  if (place.priceLevel) {
    const perPerson = parsePriceLevel(place.priceLevel);
    if (perPerson) return { level: levelFor(perPerson), perPerson, note: null, source: "google" };
  }
  return null;
}

/** "10–20 ₾" → {min 10, max 20}; "100 ₾+" or "100+ ₾" → {min 100, max null}. Exported for tests. */
export function parsePriceLevel(text: string): { min: number; max: number | null } | null {
  const range = text.match(/(\d+)\s*[–-]\s*(\d+)/);
  if (range) return { min: Number(range[1]), max: Number(range[2]) };
  const plus = text.match(/(\d+)\s*\+|(\d+)\s*₾\s*\+/);
  if (plus) return { min: Number(plus[1] ?? plus[2]), max: null };
  return null;
}

export function levelFor({ min, max }: { min: number; max: number | null }): BudgetLevel {
  if (min === 0 && (max === null || max === 0)) return "free";
  const middle = max === null ? min : (min + max) / 2;
  if (middle < CHEAP_BELOW) return "cheap";
  if (middle <= MID_UP_TO) return "mid";
  return "pricey";
}

/**
 * The price line for the card, e.g. "~10–20 ₾ per person", "~40–60 ₾ for two", "Free".
 * `forTwo`: on a date we show the total for two, and say so.
 */
export function priceText(budget: Budget, forTwo = false): string {
  if (budget.level === "free") return "Free";
  const { perPerson } = budget;
  if (!perPerson) return LEVEL_LABELS[budget.level];
  const times = forTwo ? 2 : 1;
  const amount =
    perPerson.max === null
      ? `${perPerson.min * times}+ ₾`
      : perPerson.min === perPerson.max
        ? `${perPerson.min * times} ₾`
        : `${perPerson.min * times}–${perPerson.max * times} ₾`;
  return `~${amount} ${forTwo ? "for two" : "per person"}`;
}

export const LEVEL_LABELS: Record<BudgetLevel, string> = {
  free: "Free",
  cheap: "Budget-friendly",
  mid: "Mid-range",
  pricey: "Pricey",
};

/** "₾", "₾₾", "₾₾₾" (nothing for free places). */
export function levelSigns(level: BudgetLevel): string {
  return { free: "", cheap: "₾", mid: "₾₾", pricey: "₾₾₾" }[level];
}

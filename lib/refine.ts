import type { Area } from "./areas.ts";
import { getBudget } from "./budget.ts";
import type { Place } from "./places.ts";
import { servesFood, type Preferences } from "./rules.ts";

// Changeable options (Luka, 2026-11-07, on trial): small chips with the pick, so the user can change it
// with one tap instead of typing. A chip just sends a short message, the same as typing it:
// the AI writes a new "why" in the user's language, and the "add" / "different" rules work as usual.
//   - "remove" chips (with an x): what Spotly understood ("cheap", "Vake"), tap = that no longer matters
//   - "add" chips (with +): what could change the pick ("+ food", "livelier"), only what's missing
// To remove the feature: delete this file, components/RefineChips.tsx and the `chips` lines in lib/chat.ts
// and components/ChatScreen.tsx.

export type RefineChip = { label: string; message: string; kind: "remove" | "add" };

const MAX_CHIPS = 5;
const MAX_ADD_CHIPS = 3;

type Lang = "ka" | "en";

// The parts of town as people say them in Georgian
const AREA_NAMES_KA: Record<Area, string> = {
  Vake: "ვაკე",
  Saburtalo: "საბურთალო",
  Vera: "ვერა",
  Mtatsminda: "მთაწმინდა",
  "Old Tbilisi": "ძველი თბილისი",
  Avlabari: "ავლაბარი",
  Chughureti: "ჩუღურეთი",
  Didube: "დიდუბე",
  Dighomi: "დიღომი",
  Lisi: "ლისი",
  Isani: "ისანი",
};

// [chip label, message it sends], in both languages
const TEXTS = {
  cheap: { en: ["Cheap", "Price doesn't matter"], ka: ["იაფი", "ფასს მნიშვნელობა არ აქვს"] },
  food: { en: ["Food", "I don't need food"], ka: ["საჭმელი", "საჭმელი არ მჭირდება"] },
  view: { en: ["View", "The view doesn't matter"], ka: ["ხედი", "ხედს მნიშვნელობა არ აქვს"] },
  indoor: { en: ["Inside", "Inside or outside, either is fine"], ka: ["შიგნით", "შიგნით თუ გარეთ, სულ ერთია"] },
  outdoor: { en: ["Outside", "Inside or outside, either is fine"], ka: ["გარეთ", "შიგნით თუ გარეთ, სულ ერთია"] },
  area: { en: ["", "Any part of town is fine"], ka: ["", "უბანს მნიშვნელობა არ აქვს"] },
  addFood: { en: ["Food", "I want food too"], ka: ["საჭმელი", "საჭმელიც მინდა"] },
  addCheaper: { en: ["Cheaper", "Something cheaper"], ka: ["უფრო იაფი", "უფრო იაფი მინდა"] },
  addView: { en: ["View", "Somewhere with a view"], ka: ["ხედით", "ხედიანი ადგილი მინდა"] },
  livelier: { en: ["Livelier", "Somewhere livelier"], ka: ["უფრო ცოცხალი", "უფრო ცოცხალი ადგილი მინდა"] },
  calmer: { en: ["Calmer", "Somewhere calmer"], ka: ["უფრო მშვიდი", "უფრო მშვიდი ადგილი მინდა"] },
} as const;

/** The chips for a pick: what Spotly understood (removable) first, then up to 3 things to add. */
export function refineChips(prefs: Omit<Preferences, "excludeIds">, main: Place, userText: string): RefineChip[] {
  const lang: Lang = /[Ⴀ-ჿ]/.test(userText) ? "ka" : "en";
  const chip = (key: keyof typeof TEXTS, kind: RefineChip["kind"], label?: string): RefineChip => {
    const [text, message] = TEXTS[key][lang];
    return { label: label ?? text, message, kind };
  };

  // What Spotly understood
  const remove: RefineChip[] = [];
  if (prefs.area) remove.push(chip("area", "remove", lang === "ka" ? AREA_NAMES_KA[prefs.area] : prefs.area));
  if (prefs.lowBudget) remove.push(chip("cheap", "remove"));
  if (prefs.wantsFood) remove.push(chip("food", "remove"));
  if (prefs.wantsView) remove.push(chip("view", "remove"));
  if (prefs.setting) remove.push(chip(prefs.setting, "remove"));

  // What could change the pick: only what this place doesn't have yet
  const add: RefineChip[] = [];
  const level = getBudget(main)?.level;
  if (!prefs.wantsFood && !servesFood(main)) add.push(chip("addFood", "add"));
  if (!prefs.lowBudget && (level === "mid" || level === "pricey")) add.push(chip("addCheaper", "add"));
  if (main.vibe === "calm" || (main.vibe === "moderate" && prefs.vibe !== "lively")) add.push(chip("livelier", "add"));
  if (main.vibe === "lively") add.push(chip("calmer", "add"));
  if (!prefs.wantsView && !main.view) add.push(chip("addView", "add"));

  return [...remove, ...add.slice(0, MAX_ADD_CHIPS)].slice(0, MAX_CHIPS);
}

// "Benefits" on the place card: Wi-Fi, Sockets, Food. Information for the user only:
// never used for ranking, scoring or the AI prompt (PLAN-week.md, step 1).
// Built only from data we already have, never guessed. "no" and "unknown" show nothing.

import type { Place } from "./places.ts";

const MAX_BENEFITS = 3;
const WIFI = /^(free )?wi-?fi$/i; // "free wi-fi", "wifi", "free Wi-Fi", "wi-fi" in amenities

export function getBenefits(place: Place): string[] {
  const benefits: string[] = [];
  if (place.amenities.some((a) => WIFI.test(a))) benefits.push("Wi-Fi");
  if (place.outlets === "yes") benefits.push("Sockets");
  if (place.offers?.includes("food")) benefits.push("Food"); // Google's "Offerings"
  return benefits.slice(0, MAX_BENEFITS);
}

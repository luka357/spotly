// "Good to know" tips (decided 2026-12-08): one practical tip on the card, made only from the place's own data.
// Code picks WHICH facts may become a tip; the AI only chooses one and writes it in the user's language.
//
// A tip is something you can act on: book, come early, wear good shoes, it closes soon.
// Never money (the card already shows the price), service, crowds without a "book / come early" in them,
// parking, cleaning or wheelchair access, and never a complaint about quality ("food got worse").

import { getOpenStatus } from "./hours.ts";
import type { Place } from "./places.ts";

// Cons that are practical: you can plan around them. An ALLOW list, so a new kind of con stays out until we add it.
const PRACTICAL =
  /book|reserv|fill|full|steep|\bstairs|hard to find|signage|entry|door|opens only|closes|closure|own hours|laptop|wi-?fi|smok|loud|sun|weather|taxi|indoor seating/i;
// Never a tip, even if a practical word is in the same con ("Not cheap", "service is slow, waits of 10 min").
// Also complaints about how a place handles things ("booking mix-ups reported"): that's service, not a tip.
const NEVER = /₾|lari|price|pricey|cheap|expensive|service|staff|waiter|slow|mix-?up|problem|disorgani[sz]ed|parking|clean|toilet|wheelchair/i;

export type TipConditions = {
  now: Date;
  closesInMinutes?: number; // set only when it closes soon (lib/chat.ts, the same "closes soon" the AI already gets)
  rainedInLast48h?: boolean;
};

/** The practical facts that may become this card's "Good to know", in English. [] = no tip for this place. */
export function tipFacts(place: Place, { now, closesInMinutes, rainedInLast48h }: TipConditions): string[] {
  const tips: string[] = [];

  // Closing soon: the time it closes, taken from the same label the card shows ("Open till 23:00")
  if (closesInMinutes !== undefined) {
    const till = getOpenStatus(place.hours, now)?.label.match(/till (\d{1,2}:\d{2})/)?.[1];
    if (till) tips.push(`closes at ${till}`);
  }

  if (rainedInLast48h && place.dirtPath) tips.push("the path can be muddy after the recent rain: wear good shoes");

  const cons = place.cons
    .filter((con) => PRACTICAL.test(con) && !NEVER.test(con))
    .filter((con) => !(tips.length && /^closes/i.test(con) && tips[0].startsWith("closes"))); // said once is enough
  tips.push(...cons);

  // Takes reservations: only if no con already talks about booking
  const saysBooking = cons.some((con) => /book|reserv/i.test(con));
  if (!saysBooking && place.amenities.some((a) => /reserv/i.test(a))) tips.push("takes reservations");

  return tips;
}

// Finds bad answers in the friends' usage notes (Supabase table "events"), so we don't have to read every row.
// It only finds them: fixing is up to us. Run by hand: scripts/check-visits.ts.
//
// What one note of a turn looks like: see describeTurn() in app/api/chat/route.ts.

import { getOpenStatus } from "./hours.ts";
import { isMainlyGeorgian, namesPlace, replyNamesOtherPlace, spotlyTextIn, type TextKey } from "./language.ts";
import type { Place } from "./places.ts";

export type UsageRow = {
  id: number;
  created_at: string; // ISO time from Supabase
  visit: string;
  type: string;
  data: Record<string, unknown>;
};

export type Finding = {
  problem: Problem;
  row: UsageRow;
  detail: string; // what exactly was wrong, in a few words
};

export type Problem =
  | "wrong language"
  | "names another place"
  | "doesn't name the pick"
  | "closed place shown"
  | "no answer"
  | "pick without a request"
  | "same place again"
  | "slow"
  | "daily limit hit";

/** Replies have had to name the main pick since this deploy; older ones ("Check this out.") aren't counted. */
const NAMES_PICK_SINCE = new Date("2026-11-08T20:30:00+04:00");

/** Answers slower than this are worth a look (the AI part alone is usually 3–8 s). */
export const SLOW_SECONDS = 15;

// Spotly's own texts that mean "no real answer" and "no place should be shown"
const NO_ANSWER_KEYS: TextKey[] = ["busy", "error", "dailyLimit", "tooFast"];
const NO_PICK_KEYS: TextKey[] = ["listening", "greeting", "offTopic", "didntHear", "micNothing"];

function textsOf(keys: TextKey[]): string[] {
  return keys.flatMap((key) => [spotlyTextIn(key, "en"), spotlyTextIn(key, "ka")]);
}

const str = (value: unknown): string => (typeof value === "string" ? value : "");

/** Checks every turn in the notes. Rows come oldest first; findings keep that order. */
export function checkVisits(rows: UsageRow[], places: Place[]): Finding[] {
  const byId = new Map(places.map((place) => [place.id, place]));
  const allNames = places.map((place) => place.name);
  const noAnswer = textsOf(NO_ANSWER_KEYS);
  const noPick = textsOf(NO_PICK_KEYS);
  const shownInVisit = new Map<string, Set<string>>(); // visit → main picks shown so far
  const findings: Finding[] = [];

  for (const row of rows) {
    if (row.type !== "turn") continue;
    const add = (problem: Problem, detail: string) => findings.push({ problem, row, detail });
    const said = str(row.data.text);
    const reply = str(row.data.reply);
    const mainId = str(row.data.main) || null;
    const main = mainId ? byId.get(mainId) : undefined;
    const when = new Date(row.created_at);

    // 1. Spotly answered, but not in the user's language
    if (said.trim() && reply.trim() && isMainlyGeorgian(said) !== isMainlyGeorgian(reply)) {
      add("wrong language", `said in ${isMainlyGeorgian(said) ? "Georgian" : "English"}, answered in the other`);
    }

    // 2. One of our "sorry, no answer" texts
    if (noAnswer.includes(reply)) add("no answer", reply);

    // 3. "Wait", "hi"... got a "listening" line, but a card was shown anyway
    if (mainId && noPick.includes(reply)) add("pick without a request", `"${reply}" but showed ${mainId}`);

    if (main) {
      // 4. The line above the card talks about a different place
      const other = replyNamesOtherPlace(reply, main.name, allNames);
      if (other) add("names another place", `card: ${main.name}, reply names: ${other}`);
      // 5. English replies should name the pick. (Georgian ones write the name in Georgian letters: can't check.)
      else if (when >= NAMES_PICK_SINCE && !isMainlyGeorgian(reply) && !noPick.includes(reply) && !namesPlace(reply, main.name)) {
        add("doesn't name the pick", `card: ${main.name}`);
      }
    }

    // 6. A place shown while it was closed (by today's hours: they may have changed since)
    const shown = [mainId, ...((row.data.alternatives as string[] | undefined) ?? []), str(row.data.after) || null];
    for (const id of shown) {
      const place = id ? byId.get(id) : undefined;
      const status = place ? getOpenStatus(place.hours, when) : null;
      if (place && status && !status.isOpen) add("closed place shown", `${place.name}: ${status.label}`);
    }

    // 7. "Show another" brought back a place this visit already had as the main pick
    const seen = shownInVisit.get(row.visit) ?? new Set<string>();
    if (mainId && row.data.showAnother === true && seen.has(mainId)) add("same place again", mainId);
    if (mainId) seen.add(mainId);
    shownInVisit.set(row.visit, seen);

    // 8. Slow, and 9. a model hit its daily limit on the way (only notes since 2026-11-09 have these)
    const seconds = Number(row.data.seconds);
    if (seconds > SLOW_SECONDS) add("slow", `${seconds.toFixed(1)} s: ${str(row.data.tries)}`);
    if (/ limit /.test(str(row.data.tries))) add("daily limit hit", str(row.data.tries));
  }
  return findings;
}

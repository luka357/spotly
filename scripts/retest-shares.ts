// Step 9 follow-up: from the saved retest runs (no new AI calls), per group the share of main picks that are
// within the distance limit (Skip = taxi, 7 km), open at the test time, and the same as the previous request's pick.
// Careful: the retest never sent the last-5 memory and its 15 requests are unrelated, so that last count does NOT
// test variety (scripts/variety-test.ts does).
//   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/retest-shares.ts old new-freedom new-saburtalo
import { readFileSync } from "node:fs";
import { getOpenStatus } from "../lib/hours.ts";
import { MAX_KM } from "../lib/transport.ts";
import type { WeekHours } from "../lib/places.ts";

const places = JSON.parse(readFileSync("data/places.json", "utf8")) as { id: string; hours: WeekHours | null }[];
const limit = MAX_KM.taxi;
const pct = (a: number, b: number) => `${a}/${b} (${Math.round((a / b) * 100)}%)`;
for (const group of process.argv.slice(2)) {
  let picks = 0, near = 0, open = 0, same = 0, pairs = 0;
  for (const i of [1, 2, 3]) {
    const report = JSON.parse(readFileSync(`data/eval/${group}-${i}.json`, "utf8"));
    const now = new Date(report.conditions.now);
    let previous: string | null = null;
    for (const r of report.results) {
      const id: string | null = r.main?.id ?? null;
      if (id) {
        picks++;
        if (r.main.km <= limit) near++;
        if (getOpenStatus(places.find((p) => p.id === id)?.hours ?? null, now)?.isOpen !== false) open++;
        if (previous) { pairs++; if (id === previous) same++; }
      }
      previous = id;
    }
  }
  console.log(`${group.padEnd(14)} within ${limit} km ${pct(near, picks)} | open ${pct(open, picks)} | same as previous ${pct(same, pairs)}`);
}

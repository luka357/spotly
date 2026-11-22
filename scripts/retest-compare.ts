// Step 9: compares the retest runs made by scripts/before-after.ts (data/eval/<group>-1..3.json).
// The AI answers differently each time, so one run says little. For each request this counts how often each
// place was the main pick in each group, and marks a difference only when it shows up in ALL runs
// (e.g. old code: See360 3 of 3; new code: See360 0 of 3).
//   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/retest-compare.ts old new-freedom new-saburtalo

import { readFileSync } from "node:fs";

type Result = { n: number; request: string; seconds: number; attempts?: number; main: { id: string; name: string; km: number } | null; question: string | null };
type Report = { run: string; results: Result[] };

const groups = process.argv.slice(2);
if (groups.length < 2) {
  console.error("Name at least two groups, e.g. old new-freedom new-saburtalo");
  process.exit(1);
}
const runs: Record<string, Report[]> = {};
for (const group of groups) {
  runs[group] = [1, 2, 3].map((i) => JSON.parse(readFileSync(`data/eval/${group}-${i}.json`, "utf8")) as Report);
}

const shortName = (r: Result) => (r.main ? r.main.name.split("|")[0].trim().slice(0, 22) : r.question ? "(question)" : "(no place)");
const average = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : 0);

// Per request: the main picks of each group, as "name ×count"
const requests = runs[groups[0]][0].results;
let stableDifferences = 0;
for (const [index, request] of requests.entries()) {
  console.log(`\n${request.n}. ${request.request.slice(0, 70)}`);
  const picks: Record<string, string[]> = {};
  for (const group of groups) {
    picks[group] = runs[group].map((report) => shortName(report.results[index]));
    const counts = new Map<string, number>();
    for (const name of picks[group]) counts.set(name, (counts.get(name) ?? 0) + 1);
    const text = [...counts].sort((a, b) => b[1] - a[1]).map(([name, n]) => `${name} ×${n}`).join(", ");
    const km = average(runs[group].flatMap((report) => (report.results[index].main ? [report.results[index].main!.km] : [])));
    console.log(`   ${group.padEnd(14)} ${text}   (avg ${km} km)`);
  }
  // A stable difference: a group's pick was the same in all 3 runs, and another group never had it
  for (const a of groups) {
    const always = new Set(picks[a]).size === 1 ? picks[a][0] : null;
    if (!always) continue;
    for (const b of groups) {
      if (a !== b && !picks[b].includes(always)) {
        console.log(`   → stable difference: ${a} always ${always}, ${b} never`);
        stableDifferences++;
      }
    }
  }
}

console.log("\nSummary per group (all 3 runs together):");
for (const group of groups) {
  const all = runs[group].flatMap((report) => report.results);
  const withPlace = all.filter((r) => r.main);
  const sameAllRuns = requests.filter((_, i) => new Set(runs[group].map((report) => shortName(report.results[i]))).size === 1).length;
  const distinct = new Set(withPlace.map((r) => r.main!.id)).size;
  console.log(
    `  ${group.padEnd(14)} place ${withPlace.length}/${all.length}, same pick in all 3 runs ${sameAllRuns}/${requests.length}, ` +
      `${distinct} different main places, avg ${average(withPlace.map((r) => r.main!.km))} km, ` +
      `avg ${average(all.map((r) => r.seconds))} s (slowest ${Math.max(...all.map((r) => r.seconds))} s), ` +
      `retried ${all.filter((r) => (r.attempts ?? 1) > 1).length}`,
  );
}
console.log(`\nStable differences (show up in all runs): ${stableDifferences}`);

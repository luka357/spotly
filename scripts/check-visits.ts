// Looks through the friends' usage notes and lists the bad answers (lib/visit-checks.ts says what counts as bad).
// Local tool, run by hand. Reads Supabase with the secret key from .env.local: it never leaves this computer.
//   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --env-file=.env.local scripts/check-visits.ts
// Only notes from a given day on (Tbilisi date):
//   node ... scripts/check-visits.ts 2026-11-10

import { supabaseBase } from "../lib/usage-log.ts";
import { places } from "../lib/places.ts";
import { checkVisits, type Finding, type UsageRow } from "../lib/visit-checks.ts";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("SUPABASE_URL and SUPABASE_SECRET_KEY are missing: run with --env-file=.env.local");
  process.exit(1);
}

const since = process.argv[2]; // "2026-11-10" or nothing
if (since && !/^\d{4}-\d{2}-\d{2}$/.test(since)) {
  console.error(`The date should look like 2026-11-10, not "${since}"`);
  process.exit(1);
}

let query = "select=id,created_at,visit,type,data&type=eq.turn&order=id.asc&limit=10000";
if (since) query += `&created_at=gte.${encodeURIComponent(`${since}T00:00:00+04:00`)}`;

const response = await fetch(`${supabaseBase(url)}/rest/v1/events?${query}`, {
  headers: { apikey: key, Authorization: `Bearer ${key}` },
});
if (!response.ok) {
  console.error("Supabase said", response.status, await response.text());
  process.exit(1);
}
const rows = (await response.json()) as UsageRow[];
const findings = checkVisits(rows, places);

const tbilisi = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Tbilisi", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

console.log(`${rows.length} answers checked${since ? ` since ${since}` : ""}, ${new Set(rows.map((r) => r.visit)).size} visits.`);
if (findings.length === 0) {
  console.log("Nothing wrong found.");
  process.exit(0);
}

// Grouped by problem, the most common first
const groups = new Map<string, Finding[]>();
for (const finding of findings) groups.set(finding.problem, [...(groups.get(finding.problem) ?? []), finding]);

for (const [problem, list] of [...groups].sort((a, b) => b[1].length - a[1].length)) {
  console.log(`\n== ${problem} (${list.length})`);
  for (const { row, detail } of list) {
    console.log(`  ${tbilisi(row.created_at)}  visit ${row.visit.slice(0, 6)}  row ${row.id}`);
    console.log(`    said:  ${String(row.data.text ?? "").slice(0, 120)}`);
    console.log(`    reply: ${String(row.data.reply ?? "").slice(0, 120)}`);
    console.log(`    why:   ${detail}`);
  }
}

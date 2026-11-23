// Foot runs (23 Nov): for each group of 3 saved runs (data/eval/<group>-1..3.json), how the answers split into a
// place, a question / "tell me more" (the AI chose to ask), and a real failure (no model answered, even after
// the retries), plus how far the main picks are from where the user stands. No AI calls.
//   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/foot-summary.ts foot-saburtalo new-saburtalo
import { existsSync, readFileSync } from "node:fs";
import { maxKmFor, type Transport } from "../lib/transport.ts";

for (const group of process.argv.slice(2)) {
  const files = [1, 2, 3].map((i) => `data/eval/${group}-${i}.json`).filter((f) => existsSync(f));
  const reports = files.map((f) => JSON.parse(readFileSync(f, "utf8")));
  const all = reports.flatMap((r) => r.results);
  const transport = (reports[0]?.conditions.transport ?? null) as string | null;
  const limit = maxKmFor(transport === "skip (taxi)" ? null : (transport as Transport | null));
  const withPlace = all.filter((r) => r.main);
  const failed = all.filter((r) => !r.main && !r.model);
  const asked = all.filter((r) => !r.main && r.model);
  const kms = withPlace.map((r) => r.main.km as number);
  const avg = kms.length ? (kms.reduce((a, b) => a + b, 0) / kms.length).toFixed(2) : "-";
  console.log(
    `${group.padEnd(16)} runs ${files.length} | place ${withPlace.length}/${all.length} | asked ${asked.length} | failed ${failed.length} | ` +
      `avg ${avg} km | within the ${limit} km limit ${kms.filter((k) => k <= limit).length}/${kms.length} | within 1.5 km (walking) ${kms.filter((k) => k <= 1.5).length}/${kms.length} | ` +
      `different places ${new Set(withPlace.map((r) => r.main.id)).size} | retried ${all.filter((r) => (r.attempts ?? 1) > 1).length}`,
  );
  for (const r of asked) console.log(`   asked: #${r.n} ${r.request.slice(0, 40)} → ${(r.question ?? r.reply).slice(0, 60)}`);
  for (const r of failed) console.log(`   failed: #${r.n} ${r.request.slice(0, 40)}`);
}

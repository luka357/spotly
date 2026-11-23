// Step 9 follow-up: average distance of the main pick from the SAME starting point for every group, from the
// saved retest runs (no AI calls). The old code ignores location, so measuring its picks from Freedom Square
// and from Saburtalo shows how far they are for a user standing there.
//   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/retest-distance.ts old new-freedom new-saburtalo
import { readFileSync } from "node:fs";
import { distanceKm } from "../lib/distance.ts";

const places = JSON.parse(readFileSync("data/places.json", "utf8")) as { id: string; lat: number; lng: number }[];
const points = { "Freedom Square": { lat: 41.6934, lng: 44.8015 }, "Saburtalo": { lat: 41.7255, lng: 44.756 } };
for (const [pointName, point] of Object.entries(points)) {
  console.log(`\nFrom ${pointName}:`);
  for (const group of process.argv.slice(2)) {
    const kms: number[] = [];
    for (const i of [1, 2, 3]) {
      const report = JSON.parse(readFileSync(`data/eval/${group}-${i}.json`, "utf8"));
      for (const r of report.results) {
        const place = r.main && places.find((p) => p.id === r.main.id);
        if (place) kms.push(distanceKm(point, place));
      }
    }
    const avg = kms.reduce((a, b) => a + b, 0) / kms.length;
    const within = (km: number) => kms.filter((k) => k <= km).length;
    console.log(`  ${group.padEnd(14)} avg ${avg.toFixed(1)} km | within 1.5 km ${within(1.5)}/${kms.length} | within 4 km ${within(4)}/${kms.length}`);
  }
}

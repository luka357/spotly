// One-time helper (not part of the app): Gemini reads the prices on menu photos we already
// collected (photos that rank-photos.ts marked as "menu"), for places without a Google price.
// It only copies prices that are printed on the photo; it never guesses.
//
// Run it from the project folder:
//   node --env-file=.env.local scripts/read-menus.ts
//
// Output: data/menu-prices.json (per place: the prices read from each menu photo).

import { readFileSync, writeFileSync } from "node:fs";
import { photoUrl } from "../lib/photos.ts";

const MODELS = ["gemini-3.5-flash", "gemini-3.5-flash-lite"];
const OUTPUT_FILE = "data/menu-prices.json";
const WAIT_MS = 15_000; // stay under ~5 requests per minute

type Ranking = { id: string; photos: { url: string; kind: string }[] }[];
type Place = { id: string; name: string; category: string; priceLevel: string | null };

export type MenuItem = { item: string; price: number };
export type MenuResult = { id: string; photo: string; currency: string; items: MenuItem[] };

const SCHEMA = {
  type: "object",
  properties: {
    isMenu: { type: "boolean", description: "true only if the photo shows a menu or price list with readable prices" },
    currency: { type: "string", description: "e.g. GEL, USD; GEL if the menu shows ₾ or no symbol" },
    items: {
      type: "array",
      description: "Up to 15 items with their price exactly as printed. Prefer typical items (coffee, cocktail, beer, main dish, dessert).",
      items: {
        type: "object",
        properties: { item: { type: "string" }, price: { type: "number" } },
        required: ["item", "price"],
      },
    },
  },
  required: ["isMenu", "currency", "items"],
};

async function main() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is missing. Run with: node --env-file=.env.local scripts/read-menus.ts");

  const places: Place[] = JSON.parse(readFileSync("data/places.json", "utf8"));
  const ranking: Ranking = JSON.parse(readFileSync("data/photo-ranking.json", "utf8"));

  // Menu photos of places that have no Google price yet
  const todo = ranking.flatMap((r) => {
    const place = places.find((p) => p.id === r.id);
    if (!place || place.priceLevel) return [];
    return r.photos.filter((p) => p.kind === "menu").map((p) => ({ place, url: p.url }));
  });
  console.log(`${todo.length} menu photo(s) to read\n`);

  const results: MenuResult[] = [];
  for (const [n, { place, url }] of todo.entries()) {
    console.log(`[${n + 1}/${todo.length}] ${place.name}`);
    const image = await fetch(photoUrl(url, 1600)); // big, so small print is readable
    if (!image.ok) {
      console.warn("  download failed");
      continue;
    }
    const base64 = Buffer.from(await image.arrayBuffer()).toString("base64");
    const prompt =
      `This photo was posted on Google Maps for ${place.name} (${place.category}) in Tbilisi. ` +
      `If it is a menu or price list, copy the prices that are printed on it. Never guess a price you can't read.`;

    let answer: { isMenu?: boolean; currency?: string; items?: MenuItem[] } | null = null;
    for (const model of MODELS) {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }, { inline_data: { mime_type: image.headers.get("content-type") ?? "image/jpeg", data: base64 } }] }],
          generationConfig: { responseMimeType: "application/json", responseJsonSchema: SCHEMA },
        }),
        signal: AbortSignal.timeout(90_000),
      }).catch(() => null);
      if (!response?.ok) {
        console.warn(`  ${model}: HTTP ${response?.status ?? "no answer"}`);
        continue;
      }
      const data = await response.json();
      const text = data?.candidates?.[0]?.content?.parts?.find((p: { text?: string }) => p.text)?.text;
      try {
        answer = JSON.parse(text);
        break;
      } catch {
        console.warn(`  ${model}: not JSON`);
      }
    }

    // Keep only sensible entries: a name and a positive price.
    const items = (answer?.items ?? [])
      .filter((i) => typeof i.item === "string" && typeof i.price === "number" && i.price > 0)
      .slice(0, 15);
    if (answer?.isMenu && items.length > 0) {
      results.push({ id: place.id, photo: url, currency: String(answer.currency ?? "GEL"), items });
      console.log(`  ${items.length} prices: ${items.slice(0, 4).map((i) => `${i.item} ${i.price}`).join(", ")}`);
    } else {
      console.log("  no readable prices");
    }
    writeFileSync(OUTPUT_FILE, JSON.stringify(results, null, 2) + "\n");
    if (n < todo.length - 1) await new Promise((resolve) => setTimeout(resolve, WAIT_MS));
  }
  console.log(`\nDone: ${results.length} menu(s) with prices in ${OUTPUT_FILE}`);
}

main();

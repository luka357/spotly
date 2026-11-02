// One-time helper (not part of the app): Gemini looks at each place's photos and scores them,
// so the best ones come first. It only REORDERS the photos we collected; it never adds new ones.
//
// Run it from the project folder:
//   node --env-file=.env.local scripts/rank-photos.ts             all places not done yet
//   node --env-file=.env.local scripts/rank-photos.ts <place-id>  just one place (to test)
//
// Input:  data/new-photos.json  ({ id, photos[] } per place, collected from Google Maps)
// Output: data/photo-ranking.json  (per place: every photo with a score, best first)
//
// Free tier: ~5 requests per minute, so we send one request per place and wait between them.
// The output is saved after every place: if we hit the daily limit, run it again later
// and it continues where it stopped.
//
// Note: the app's AI calls all live in lib/ai.ts (CLAUDE.md, rule 3). This script is a separate
// tool we run once on our own computer; it never ships with the app.

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { photoUrl } from "../lib/photos.ts";

const MODELS = ["gemini-3.5-flash", "gemini-3.5-flash-lite"];
const IMAGE_WIDTH = 640; // big enough to judge a photo, small enough to send quickly
const WAIT_BETWEEN_PLACES_MS = 15_000; // 4 requests per minute, under the free limit
const OUTPUT_FILE = "data/photo-ranking.json";

type PlaceInfo = { id: string; name: string; category: string; summary: string };
type NewPhotos = { id: string; photos: string[] };

export type RankedPhoto = {
  url: string;
  score: number; // 1–10, how good it is as the place's photo in our card
  kind: string; // what the photo shows, e.g. "interior", "food", "menu"
  note: string; // a few words on why
};
export type PlaceRanking = { id: string; photos: RankedPhoto[]; failed: string[] };

// ---------- What we ask Gemini ----------

const KINDS = ["atmosphere", "interior", "exterior", "view", "food", "drink", "activity", "menu", "people", "other"];

const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    photos: {
      type: "array",
      items: {
        type: "object",
        properties: {
          photo: { type: "integer", description: "The photo number, as given before each image" },
          score: { type: "integer", minimum: 1, maximum: 10 },
          kind: { type: "string", enum: KINDS },
          note: { type: "string", description: "Max 8 words" },
        },
        required: ["photo", "score", "kind", "note"],
      },
    },
  },
  required: ["photos"],
};

function buildPrompt(place: PlaceInfo, count: number): string {
  return [
    `You help pick photos for Spotly, an app for young people in Tbilisi that suggests one place to go right now.`,
    `The place: ${place.name} (${place.category}). ${place.summary}`,
    ``,
    `Below are ${count} photos of this place, numbered from 1. Score each one from 1 to 10:`,
    `how well would it work as the big photo on the place's card, making someone want to go there?`,
    ``,
    `Score high (8–10): beautiful, bright, sharp photos that show the atmosphere, the interior,`,
    `the view or what you do there (for a cafe: a cozy room or a great coffee; for a park: the greenery).`,
    `Score low (1–3): menus, price lists, signs, receipts, screenshots, dark or blurry photos,`,
    `close-up selfies, half-eaten food, photos that don't show this kind of place at all.`,
    `If two photos are nearly the same, give the weaker one a much lower score.`,
    ``,
    `Return one entry for every photo.`,
  ].join("\n");
}

// ---------- Download the photos ----------

type Image = { url: string; mimeType: string; base64: string };

async function download(url: string): Promise<Image | null> {
  try {
    const response = await fetch(photoUrl(url, IMAGE_WIDTH), { signal: AbortSignal.timeout(15_000) });
    const mimeType = response.headers.get("content-type") ?? "";
    if (!response.ok || !mimeType.startsWith("image/")) return null;
    const base64 = Buffer.from(await response.arrayBuffer()).toString("base64");
    return { url, mimeType, base64 };
  } catch {
    return null;
  }
}

// ---------- Ask Gemini ----------

type Score = { photo: number; score: number; kind: string; note: string };

// "busy" = over the limit or overloaded (try another model / later); "error" = something else.
async function askGemini(prompt: string, images: Image[], apiKey: string): Promise<Score[] | "busy" | "error"> {
  // Text and images take turns: "Photo 1:", image, "Photo 2:", image, ...
  const parts: object[] = [{ text: prompt }];
  images.forEach((image, i) => {
    parts.push({ text: `Photo ${i + 1}:` });
    parts.push({ inline_data: { mime_type: image.mimeType, data: image.base64 } });
  });

  let sawBusy = false;
  for (const model of MODELS) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: { responseMimeType: "application/json", responseJsonSchema: RESPONSE_SCHEMA },
        }),
        signal: AbortSignal.timeout(90_000),
      });
      if (response.status === 429 || response.status >= 500) {
        console.warn(`  ${model}: HTTP ${response.status}`);
        sawBusy = true;
        continue;
      }
      if (!response.ok) {
        console.error(`  ${model}: HTTP ${response.status}`, (await response.text()).slice(0, 300));
        continue;
      }
      const data = await response.json();
      const text = data?.candidates?.[0]?.content?.parts?.find((p: { text?: string }) => p.text)?.text;
      const scores = checkScores(JSON.parse(text), images.length);
      if (scores) return scores;
      console.warn(`  ${model}: answer in the wrong shape, discarded`);
    } catch (error) {
      console.warn(`  ${model}:`, error instanceof Error ? error.message : error);
      sawBusy = true;
    }
  }
  return sawBusy ? "busy" : "error";
}

/** Keeps only entries that make sense: a real photo number, a score 1–10, each photo once. */
function checkScores(raw: unknown, count: number): Score[] | null {
  const list = (raw as { photos?: unknown })?.photos;
  if (!Array.isArray(list)) return null;
  const byPhoto = new Map<number, Score>();
  for (const item of list) {
    const { photo, score, kind, note } = item ?? {};
    if (!Number.isInteger(photo) || photo < 1 || photo > count || byPhoto.has(photo)) continue;
    if (!Number.isInteger(score) || score < 1 || score > 10) continue;
    byPhoto.set(photo, {
      photo,
      score,
      kind: KINDS.includes(kind) ? kind : "other",
      note: typeof note === "string" ? note.slice(0, 80) : "",
    });
  }
  return byPhoto.size > 0 ? [...byPhoto.values()] : null;
}

// ---------- Main ----------

async function main() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is missing. Run with: node --env-file=.env.local scripts/rank-photos.ts");

  const places: PlaceInfo[] = JSON.parse(readFileSync("data/places.json", "utf8"));
  const newPhotos: NewPhotos[] = JSON.parse(readFileSync("data/new-photos.json", "utf8"));
  const results: PlaceRanking[] = existsSync(OUTPUT_FILE) ? JSON.parse(readFileSync(OUTPUT_FILE, "utf8")) : [];

  const onlyId = process.argv[2];
  const todo = newPhotos.filter((p) => (onlyId ? p.id === onlyId : !results.some((r) => r.id === p.id)));
  if (todo.length === 0) {
    console.log(onlyId ? `No place with id "${onlyId}" in data/new-photos.json` : "All places are done.");
    return;
  }
  console.log(`${todo.length} place(s) to do\n`);

  for (const [n, entry] of todo.entries()) {
    const place = places.find((p) => p.id === entry.id);
    if (!place) {
      console.warn(`${entry.id}: not in places.json, skipped`);
      continue;
    }
    console.log(`[${n + 1}/${todo.length}] ${place.name}`);

    const downloaded = await Promise.all(entry.photos.map(download));
    const images = downloaded.filter((image): image is Image => image !== null);
    const failed = entry.photos.filter((_, i) => downloaded[i] === null);
    if (failed.length) console.warn(`  ${failed.length} photo(s) failed to download`);
    if (images.length === 0) continue;

    // Busy (overloaded or per-minute limit): wait a minute and try again, up to 3 times.
    let scores = await askGemini(buildPrompt(place, images.length), images, apiKey);
    for (let retry = 1; scores === "busy" && retry <= 3; retry++) {
      console.log(`  busy, waiting 60 s (retry ${retry}/3)`);
      await new Promise((resolve) => setTimeout(resolve, 60_000));
      scores = await askGemini(buildPrompt(place, images.length), images, apiKey);
    }
    if (scores === "busy") {
      console.error("\nGemini is busy or the free limit is used up. Saved what we have; run again later.");
      break;
    }
    if (scores === "error") {
      console.warn("  no usable answer, skipped (it will be tried again next run)");
      continue;
    }

    // Photos Gemini forgot to score go to the end with score 0.
    const photos: RankedPhoto[] = images
      .map((image, i) => {
        const s = scores.find((x) => x.photo === i + 1);
        return { url: image.url, score: s?.score ?? 0, kind: s?.kind ?? "other", note: s?.note ?? "not scored" };
      })
      .sort((a, b) => b.score - a.score);
    console.log(`  best: ${photos.slice(0, 3).map((p) => `${p.score} ${p.kind}`).join(", ")}`);

    // Replace this place's old result (if any) and save right away.
    const index = results.findIndex((r) => r.id === entry.id);
    const result = { id: entry.id, photos, failed };
    if (index === -1) results.push(result);
    else results[index] = result;
    writeFileSync(OUTPUT_FILE, JSON.stringify(results, null, 2) + "\n");

    if (n < todo.length - 1) await new Promise((resolve) => setTimeout(resolve, WAIT_BETWEEN_PLACES_MS));
  }

  console.log(`\nDone: ${results.length}/${newPhotos.length} places in ${OUTPUT_FILE}`);
}

main();

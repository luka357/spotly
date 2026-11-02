import { existsSync, readFileSync } from "node:fs";
import { Suspense } from "react";
import { connection } from "next/server";
import { PhotoReview, type ReviewPlace } from "@/components/PhotoReview";
import { places } from "@/lib/places";

// TEMPORARY page for choosing each place's photos. Delete before shipping.
// Open http://localhost:3000/preview/photos
//
// Reads data/photo-ranking.json (Gemini's scores, from scripts/rank-photos.ts) and
// data/photo-choices.json (what you saved here before). "Save" writes your choices back
// to data/photo-choices.json through /api/preview/photos (works only with `npm run dev`).

const MAX_DEFAULT = 5; // AI's suggestion: its best photos, at most this many...
const MIN_SCORE = 6; // ...with at least this score

type Ranking = { id: string; photos: ReviewPlace["photos"] }[];

export default function PhotosPreview() {
  return (
    <Suspense>
      <PhotosLoader />
    </Suspense>
  );
}

async function PhotosLoader() {
  await connection(); // read the files fresh on every visit (the ranking script may still be running)

  const ranking: Ranking = readJson("data/photo-ranking.json") ?? [];
  const choices: Record<string, string[]> = readJson("data/photo-choices.json") ?? {};

  const items: ReviewPlace[] = ranking.map((r) => {
    const place = places.find((p) => p.id === r.id);
    const aiPick = r.photos.filter((p) => p.score >= MIN_SCORE).slice(0, MAX_DEFAULT).map((p) => p.url);
    return {
      id: r.id,
      name: place?.name ?? r.id,
      category: place?.category ?? "",
      photos: r.photos,
      chosen: choices[r.id] ?? aiPick,
      saved: r.id in choices,
    };
  });

  return <PhotoReview items={items} totalPlaces={places.length} />;
}

function readJson<T>(path: string): T | null {
  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as T) : null;
}

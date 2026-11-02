import { writeFileSync } from "node:fs";
import newPhotos from "@/data/new-photos.json";

// TEMPORARY: saves the photo choices from /preview/photos into data/photo-choices.json.
// Only works on your own computer with `npm run dev`. Delete before shipping.

export async function POST(request: Request) {
  // Never let the live site write files
  if (process.env.NODE_ENV !== "development") return new Response("Not found", { status: 404 });

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object") return new Response("Bad request", { status: 400 });

  // Keep only real place IDs and photo links we collected ourselves (nothing new sneaks in).
  const choices: Record<string, string[]> = {};
  for (const { id, photos } of newPhotos) {
    const chosen = body[id];
    if (Array.isArray(chosen)) choices[id] = chosen.filter((url) => photos.includes(url));
  }

  writeFileSync("data/photo-choices.json", JSON.stringify(choices, null, 2) + "\n");
  return Response.json({ saved: Object.keys(choices).length });
}

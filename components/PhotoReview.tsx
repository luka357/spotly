"use client";
// Runs in the browser: you tap photos to choose them, and "Save" sends your choices to the server.

import { useState } from "react";
import { photoUrl } from "@/lib/photos";

export type ReviewPhoto = { url: string; score: number; kind: string; note: string };
export type ReviewPlace = {
  id: string;
  name: string;
  category: string;
  photos: ReviewPhoto[]; // best first, as Gemini scored them
  chosen: string[]; // the photos for the card, in order (your saved choice or the AI's suggestion)
  saved: boolean; // true if you already saved a choice for this place
};

type Props = { items: ReviewPlace[]; totalPlaces: number };

// Tap a photo to add it (it gets the next number), tap again to remove it.
// Number 1 is the big photo on the card.
export function PhotoReview({ items, totalPlaces }: Props) {
  const [chosen, setChosen] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(items.map((item) => [item.id, item.chosen])),
  );
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");

  function toggle(placeId: string, url: string) {
    setChosen((old) => {
      const list = old[placeId] ?? [];
      const next = list.includes(url) ? list.filter((u) => u !== url) : [...list, url];
      return { ...old, [placeId]: next };
    });
    setStatus("idle");
  }

  async function save() {
    setStatus("saving");
    try {
      const response = await fetch("/api/preview/photos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(chosen),
      });
      setStatus(response.ok ? "saved" : "error");
    } catch {
      setStatus("error");
    }
  }

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-10 p-5 pb-28">
      <header>
        <h1 className="font-display text-2xl font-bold">Choose photos</h1>
        <p className="mt-1 text-sm text-muted">
          {items.length} of {totalPlaces} places scored. Tap to choose, tap again to remove. Number 1 is the big
          photo. The small label is Gemini&apos;s score (1–10).
        </p>
      </header>

      {items.map((item) => {
        const list = chosen[item.id] ?? [];
        return (
          <section key={item.id}>
            <h2 className="font-display text-lg font-semibold">
              {item.name} <span className="text-sm font-normal text-muted">{item.category}</span>
              {item.saved && <span className="ml-2 text-xs font-normal text-muted">(saved before)</span>}
            </h2>
            <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
              {item.photos.map((photo) => {
                const position = list.indexOf(photo.url);
                const isChosen = position !== -1;
                return (
                  <button
                    key={photo.url}
                    type="button"
                    onClick={() => toggle(item.id, photo.url)}
                    title={`${photo.score}/10, ${photo.kind}: ${photo.note}`}
                    aria-pressed={isChosen}
                    aria-label={`Photo, score ${photo.score}, ${photo.kind}: ${photo.note}`}
                    className={`relative aspect-square overflow-hidden rounded-2xl bg-line ${
                      isChosen ? "ring-4 ring-accent" : "opacity-60 hover:opacity-100"
                    }`}
                  >
                    {/* Plain <img>: see the note in PlacePhotos.tsx */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photoUrl(photo.url, 400)}
                      alt=""
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute bottom-1.5 left-1.5 rounded-full bg-ink/70 px-2 py-0.5 text-xs text-card">
                      {photo.score} {photo.kind}
                    </span>
                    {isChosen && (
                      <span className="absolute right-1.5 top-1.5 grid size-7 place-items-center rounded-full bg-accent text-sm font-bold text-ink">
                        {position + 1}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}

      <div className="fixed inset-x-0 bottom-0 flex items-center justify-center gap-3 border-t border-line bg-card p-3">
        <button
          type="button"
          onClick={save}
          disabled={status === "saving"}
          className="h-12 rounded-full bg-accent px-6 font-semibold text-ink disabled:opacity-50"
        >
          {status === "saving" ? "Saving..." : "Save choices"}
        </button>
        <span className="text-sm text-muted" role="status">
          {status === "saved" && "Saved to data/photo-choices.json"}
          {status === "error" && "Couldn't save. Is npm run dev running?"}
        </span>
      </div>
    </main>
  );
}

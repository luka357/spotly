"use client";

import { useState } from "react";
import { getBudget, levelSigns } from "@/lib/budget";
import type { Place } from "@/lib/places";
import { photoUrl } from "@/lib/photos";
import { StarIcon } from "./icons";

export type AlternativeItem = { place: Place; text: string }; // text: how it differs from the main pick

type Props = {
  items: AlternativeItem[];
  onChoose: (placeId: string) => void; // tapped: make it the main pick
  noMoreLeft?: boolean; // these are the last places that fit right now
};

// "Also worth a look": 2 small cards under the main pick.
export function Alternatives({ items, onChoose, noMoreLeft = false }: Props) {
  const note = noMoreLeft && (
    <p className="mt-3 text-center text-sm text-muted">That&apos;s everything that fits and is open right now.</p>
  );
  if (items.length === 0) return note || null;

  return (
    <section className="mt-6" aria-labelledby="alternatives-title">
      <h3 id="alternatives-title" className="text-xs font-semibold uppercase tracking-wider text-muted">
        Also worth a look
      </h3>
      {/* grid-cols-1 + min-w-0: a long name ("BNKR specialty coffee roasters") is cut with "...", it never makes the
          card wider than the screen (it did on an iPhone, 2026-11-08: the whole pick slid sideways) */}
      <ul className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {items.map(({ place, text }) => (
          <li key={place.id} className="min-w-0">
            <button
              type="button"
              onClick={() => onChoose(place.id)}
              data-track="alternative"
              data-track-place={place.id}
              className="flex w-full items-center gap-3 rounded-[20px] bg-card p-2.5 pr-4 text-left shadow-soft transition hover:ring-1 hover:ring-line"
            >
              <Thumbnail src={place.photos[0]} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{place.name}</span>
                {text && <span className="mt-0.5 line-clamp-2 text-sm leading-snug text-muted">{text}</span>}
              </span>
              <span className="flex shrink-0 flex-col items-end gap-0.5 text-sm font-medium">
                <span className="flex items-center gap-1">
                  <StarIcon className="size-3.5" />
                  {place.rating}
                </span>
                {/* ₾ / ₾₾ / ₾₾₾ or "Free", so you can compare prices at a glance */}
                <PriceSigns place={place} />
              </span>
            </button>
          </li>
        ))}
      </ul>
      {note}
    </section>
  );
}

// First photo of the place, or a grey square if it fails to load (Google photo links can expire).
function Thumbnail({ src }: { src?: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <span aria-hidden="true" className="size-16 shrink-0 rounded-[14px] bg-chip" />;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- plain <img> for Google photos, see PlacePhotos
    <img
      src={photoUrl(src, 160)}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="size-16 shrink-0 rounded-[14px] object-cover"
    />
  );
}

function PriceSigns({ place }: { place: Place }) {
  const budget = getBudget(place);
  if (!budget) return null;
  if (budget.level === "free") return <span className="text-xs text-muted">Free</span>;
  return (
    <span className="text-xs text-muted" aria-label={`Price level ${levelSigns(budget.level).length} of 3`}>
      {levelSigns(budget.level)}
    </span>
  );
}

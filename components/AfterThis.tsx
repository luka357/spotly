import type { Place } from "@/lib/places";
import { WalkIcon } from "./icons";

type Props = {
  from: Place; // the main pick
  place: Place; // the place for afterwards ("coffee, then a walk")
  minutes: number; // rough minutes on foot (lib/areas.ts)
};

// "After this": one quiet line under the card, so the card doesn't get busier.
// Tapping it opens walking directions from the main pick to this place in Google Maps.
export function AfterThis({ from, place, minutes }: Props) {
  const url = `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${place.lat},${place.lng}&travelmode=walking`;
  return (
    <a
      href={url}
      data-track="after"
      data-track-place={place.id}
      target="_blank"
      rel="noopener noreferrer"
      className="mt-3 flex min-h-11 items-center gap-3 rounded-full bg-chip px-4 py-2 text-sm transition hover:brightness-95"
    >
      <WalkIcon className="size-[18px] shrink-0 text-muted" />
      <span className="min-w-0 flex-1 truncate">
        <span className="text-muted">After this: </span>
        <span className="font-semibold">{place.name}</span>
      </span>
      <span className="shrink-0 text-muted">{minutes} min walk</span>
    </a>
  );
}

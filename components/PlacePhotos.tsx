"use client";
// "use client" = this component runs in the browser too, because it reacts to
// scrolling (photo counter) and to images that fail to load.

import { useState } from "react";
import { photoUrl } from "@/lib/photos";

type Props = { photos: string[]; name: string; badge?: React.ReactNode };

// Phones / narrow cards: one photo at a time, swipe sideways, "1 / 3" counter.
// Wide cards (@2xl, see PlaceCard): one big photo and two small ones in a grid.
export function PlacePhotos({ photos, name, badge }: Props) {
  const [current, setCurrent] = useState(0);
  // Always show at least one tile, so a place with no photos still gets a placeholder.
  const tiles = photos.length > 0 ? photos : [""];

  function handleScroll(event: React.UIEvent<HTMLDivElement>) {
    const strip = event.currentTarget;
    setCurrent(Math.round(strip.scrollLeft / strip.clientWidth));
  }

  return (
    <div className="relative">
      {/* Narrow: horizontal strip that snaps to one photo at a time */}
      <div
        onScroll={handleScroll}
        className="flex aspect-[350/188] snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] @2xl:hidden"
      >
        {tiles.map((src, i) => (
          <Photo key={i} src={src} width={900} alt={`${name}, photo ${i + 1}`} className="w-full shrink-0 snap-center" />
        ))}
      </div>

      {/* Wide: big photo + two small ones */}
      <div className="hidden h-[304px] grid-cols-[2fr_1fr] grid-rows-2 gap-1 @2xl:grid">
        <Photo src={tiles[0]} width={1200} alt={`${name}, photo 1`} className="row-span-2" />
        <Photo src={tiles[1] ?? ""} width={600} alt={`${name}, photo 2`} />
        <Photo src={tiles[2] ?? ""} width={600} alt={`${name}, photo 3`} />
      </div>

      {badge && <div className="absolute left-3 top-3">{badge}</div>}

      {tiles.length > 1 && (
        <span className="absolute bottom-3 right-3 rounded-full bg-ink/70 px-2.5 py-1 text-xs font-medium text-card @2xl:hidden">
          {current + 1} / {tiles.length}
        </span>
      )}
    </div>
  );
}

// One photo. Google photo URLs can expire; if loading fails we show a neutral placeholder.
// `width`: how many pixels wide to ask Google for (about 2× the size on screen, for sharp phone screens).
type PhotoProps = { src: string; width: number; alt: string; className?: string };

function Photo({ src, width, alt, className = "" }: PhotoProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return <div className={`bg-line ${className}`} role="img" aria-label={`${alt} (not available)`} />;
  }

  return (
    // We use a plain <img> on purpose: next/image would send every Google photo through
    // our server for resizing, which costs Vercel usage and isn't needed for a proof of concept.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={photoUrl(src, width)}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`h-full w-full bg-line object-cover ${className}`}
    />
  );
}

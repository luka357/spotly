"use client";
// "use client" = this component runs in the browser too, because it reacts to
// scrolling (which photo you're on), arrow clicks and images that fail to load.

import { useRef, useState } from "react";
import { photoUrl } from "@/lib/photos";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons";

type Props = { photos: string[]; name: string; badge?: React.ReactNode };

// One big photo at a time. Swipe sideways to see the next one (phones, trackpads),
// or use the arrows (wide cards, `@2xl`, see PlaceCard). Dots show which photo you're on.
// Phones get a tall 4:3 photo; wide cards a 2:1 one, so the text still fits on screen.
export function PlacePhotos({ photos, name, badge }: Props) {
  const stripRef = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState(0);
  // Always show at least one tile, so a place with no photos still gets a placeholder.
  const tiles = photos.length > 0 ? photos : [""];

  // Scrolling (by swipe or by the arrows) updates the dots.
  function handleScroll() {
    const strip = stripRef.current;
    if (strip) setCurrent(Math.round(strip.scrollLeft / strip.clientWidth));
  }

  // Arrows: scroll one photo width left (-1) or right (+1). The browser animates it.
  function go(step: -1 | 1) {
    const strip = stripRef.current;
    if (strip) strip.scrollBy({ left: step * strip.clientWidth, behavior: "smooth" });
  }

  return (
    <div className="relative">
      <div
        ref={stripRef}
        onScroll={handleScroll}
        className="flex aspect-[4/3] snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] @2xl:aspect-[2/1]"
      >
        {tiles.map((src, i) => (
          <Photo
            key={i}
            src={src}
            alt={`${name}, photo ${i + 1} of ${tiles.length}`}
            eager={i === 0}
            className="w-full shrink-0 snap-center"
          />
        ))}
      </div>

      {badge && <div className="absolute left-3 top-3">{badge}</div>}

      {tiles.length > 1 && (
        <>
          {/* Arrows: only on wide cards; on phones you swipe */}
          <ArrowButton label="Previous photo" onClick={() => go(-1)} hidden={current === 0} className="left-2">
            <ChevronLeftIcon className="size-8" />
          </ArrowButton>
          <ArrowButton label="Next photo" onClick={() => go(1)} hidden={current >= tiles.length - 1} className="right-2">
            <ChevronRightIcon className="size-8" />
          </ArrowButton>

          {/* Dots: the current one is wider. A soft dark pill behind them keeps them visible on bright photos. */}
          <div
            className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5 rounded-full bg-black/35 px-2 py-1.5"
            aria-hidden="true"
          >
            {tiles.map((_, i) => (
              <span
                key={i}
                className={`h-1.5 rounded-full transition-all ${
                  i === current ? "w-4 bg-white" : "w-1.5 bg-white/60"
                }`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

type ArrowProps = {
  label: string;
  onClick: () => void;
  hidden: boolean; // no photo in that direction
  className: string;
  children: React.ReactNode;
};

function ArrowButton({ label, onClick, hidden, className, children }: ArrowProps) {
  if (hidden) return null;
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      // No background: just a soft white chevron. The faint shadow keeps it visible on bright photos.
      // The button stays 44px big (easy to hit), even though the chevron itself is thin.
      className={`absolute top-1/2 hidden size-11 -translate-y-1/2 place-items-center text-white/80 drop-shadow-[0_1px_3px_rgba(0,0,0,0.35)] transition hover:text-white @2xl:grid ${className}`}
    >
      {children}
    </button>
  );
}

// One photo. Google photo URLs can expire; if loading fails we show a neutral placeholder.
// `srcSet` offers the photo in 3 widths; the browser downloads the one that fits the screen
// (a phone takes the small one, a big screen the large one), so it's sharp without being slow.
type PhotoProps = { src: string; alt: string; eager: boolean; className?: string };

function Photo({ src, alt, eager, className = "" }: PhotoProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return <div className={`bg-line ${className}`} role="img" aria-label={`${alt} (not available)`} />;
  }

  return (
    // We use a plain <img> on purpose: next/image would send every Google photo through
    // our server for resizing, which costs Vercel usage and isn't needed for a proof of concept.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={photoUrl(src, 1200)}
      srcSet={[800, 1200, 1600].map((w) => `${photoUrl(src, w)} ${w}w`).join(", ")}
      sizes="(min-width: 1024px) 830px, 100vw"
      alt={alt}
      // The first photo loads right away; the others only when you get close to them.
      loading={eager ? "eager" : "lazy"}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`h-full w-full bg-line object-cover ${className}`}
    />
  );
}

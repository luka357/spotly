import { getBenefits } from "@/lib/benefits";
import { getBudget, priceText } from "@/lib/budget";
import { tbilisiDateOf, type PlaceEvent } from "@/lib/events";
import type { Place } from "@/lib/places";
import { MapPreview } from "./MapPreview";
import { PlacePhotos } from "./PlacePhotos";
import { ChevronRightIcon, NavigationIcon, StarIcon } from "./icons";

type Props = {
  place: Place;
  // "Why this place": written by the AI
  reason: string;
  reasonTitle?: string; // the heading above `reason` (default "Why this place")
  // "Good to know": one honest downside the AI picked from the place's cons because it matters now
  goodToKnow?: string;
  // Big spaces with venues inside (Zeche, Fabrika...): the venue the AI suggests heading to
  spot?: string | null;
  // Open/closed info, from `place.hours` and the current time (lib/hours.ts)
  openStatus?: { isOpen: boolean; label: string };
  // "Show another" button: asks Spotly for a different place
  onShowAnother?: () => void;
  busy?: boolean; // Spotly is thinking: the button waits
  noMoreLeft?: boolean; // nothing else fits right now: the button turns off
  forTwo?: boolean; // a date: show the price for two (and say so)
  event?: PlaceEvent | null; // what's on there today (lib/events.ts), with a link to where it came from
};

// The pick: one place, shown as a card with the actions under it.
//
// `@container` makes this wrapper a "container": the `@2xl:` classes inside react to the
// width of this box (not the whole screen). So the same card looks right on a phone,
// in a narrow column, or in the wide right side of the browser layout.
export function PlacePick(props: Props) {
  return (
    // data-track-place: taps inside the card are noted with this place (components/UsageTracker.tsx)
    <div className="@container" data-track-place={props.place.id}>
      <article className="overflow-hidden rounded-[28px] bg-card shadow-soft">
        {/* key: a new place gets a fresh photo strip, so it starts again at photo 1 */}
        <PlacePhotos
          key={props.place.id}
          photos={props.place.photos}
          name={props.place.name}
          badge={<OpenBadge isOpen={props.openStatus?.isOpen} />}
        />
        <CardBody {...props} />
      </article>

      {/* On narrow cards (phones) Directions sits under the card, the whole width; "Show other places" goes under
          the alternatives (<ShowOtherPlaces />, Luka 2026-11-11). On wide cards both are inside the card. */}
      <div className="mt-3 @2xl:hidden">
        <PlaceActions place={props.place} />
      </div>
    </div>
  );
}

function CardBody({ place, reason, reasonTitle = "Why this place", goodToKnow, spot, openStatus, onShowAnother, busy, noMoreLeft, forTwo = false, event }: Props) {
  const location = place.district ?? place.address.split(",")[0];
  const tags = getTags(place);
  const benefits = getBenefits(place); // Wi-Fi, Sockets, Food: info only, never used for ranking
  const budget = getBudget(place); // null: no source tells us the price, so we show none

  return (
    <div className="p-5 @2xl:grid @2xl:grid-cols-[1fr_minmax(0,360px)] @2xl:gap-6 @2xl:p-6">
      <div>
        <h2 className="font-display text-2xl font-bold leading-tight tracking-[0.05em] @2xl:text-3xl">
          {place.name}
        </h2>

        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-sm text-muted">
          <StarIcon className="size-3.5 text-ink" />
          <span className="font-semibold text-ink">{place.rating}</span>
          <span>({place.reviewCount})</span>
          <span aria-hidden="true">·</span>
          <span>{location}</span>
          {/* The dot goes with the category, so a wrapped line never ends in a lone "·" */}
          <span>
            <span aria-hidden="true">· </span>
            {place.category}
          </span>
        </p>

        {/* Price: per person, or for two on a date. The note says what it's for (e.g. "a cocktail"). */}
        {budget && (
          <p className="mt-1.5 text-sm">
            <span className="font-semibold">{priceText(budget, forTwo)}</span>
            {budget.note && <span className="text-muted"> · {budget.note}</span>}
          </p>
        )}

        <ul className="mt-3 flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <li key={tag} className="rounded-full bg-chip px-3 py-1.5 text-[13px] font-medium">
              {tag}
            </li>
          ))}
          {openStatus && (
            <li className="rounded-full bg-chip px-3 py-1.5 text-[13px] font-medium">
              {openStatus.label}
            </li>
          )}
        </ul>

        {/* Benefits (lib/benefits.ts): outlined, so they read as "what's there", not as the vibe tags above.
            Nothing known → no row. */}
        {benefits.length > 0 && (
          <ul aria-label="What's there" className="mt-2 flex flex-wrap gap-1.5">
            {benefits.map((benefit) => (
              <li key={benefit} className="rounded-full border border-line px-3 py-1 text-[13px] text-muted">
                {benefit}
              </li>
            ))}
          </ul>
        )}

        {/* Can be empty when an alternative without an AI text was tapped */}
        {reason && (
          <>
            <h3 className="mt-4 text-xs font-semibold uppercase tracking-wider text-muted">{reasonTitle}</h3>
            <p className="mt-1 leading-relaxed">{reason}</p>
          </>
        )}

        {/* An event there today: time, name, price, and the page it came from so people can check */}
        {/* (A chat saved in the browser can come back tomorrow: then yesterday's event is left out.) */}
        {event && event.date === tbilisiDateOf(new Date()) && (
          <div>
            <h3 className="mt-4 text-xs font-semibold uppercase tracking-wider text-muted">On today</h3>
            <p className="mt-1 text-sm leading-relaxed">
              <span className="font-semibold">{event.start}</span> · {event.title}
              {event.price && <span className="text-muted"> · {event.price}</span>}
            </p>
            <a
              href={event.url}
              target="_blank"
              rel="noopener noreferrer"
              data-track="event"
              className="mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-medium underline underline-offset-4"
            >
              Details and tickets
              <ChevronRightIcon className="size-4" />
            </a>
          </div>
        )}

        {/* Several venues under one roof: list them, the one that fits the request first and highlighted */}
        {place.spots && place.spots.length > 0 && <InsideSpots spots={place.spots} chosen={spot ?? null} />}

        {/* An honest downside that matters right now (picked by the AI from the place's cons).
            Hidden when nothing matters now. */}
        {goodToKnow && (
          <div>
            <h3 className="mt-4 text-xs font-semibold uppercase tracking-wider text-muted">Good to know</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              {goodToKnow}
            </p>
          </div>
        )}

        {/* The latest reviews are worse than the rating: always shown, so people know before they go */}
        {place.recentReviews && (
          <div>
            <h3 className="mt-4 text-xs font-semibold uppercase tracking-wider text-muted">Recent reviews</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted">{place.recentReviews}</p>
          </div>
        )}

        {/* Phones: under the text. Wide screens: in the right column, under the buttons (below). */}
        <div className="@2xl:hidden">
          <WhatPeopleSay place={place} />
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3 @2xl:mt-0">
        <MapPreview href={place.mapsUrl} label={location} lat={place.lat} lng={place.lng} />
        <div className="hidden @2xl:block">
          <PlaceActions place={place} onShowAnother={onShowAnother} busy={busy} noMoreLeft={noMoreLeft} />
        </div>
        {/* Wide screens: under "Show other places", so both columns end at about the same height (Luka, 2026-11-18) */}
        <div className="hidden @2xl:block">
          <WhatPeopleSay place={place} />
        </div>
      </div>
    </div>
  );
}

type ActionsProps = {
  place: Place;
  onShowAnother?: () => void;
  busy?: boolean;
  noMoreLeft?: boolean;
};

// Directions, and "Show other places" when `onShowAnother` is given (wide cards; phones have it under the alternatives)
function PlaceActions({ place, onShowAnother, busy = false, noMoreLeft = false }: ActionsProps) {
  // Google Maps "directions" link (works on phones and desktop, opens the Maps app if installed).
  const directionsUrl = `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lng}`;

  return (
    <div className="flex flex-col gap-3">
      <a
        href={directionsUrl}
        data-track="directions"
        target="_blank"
        rel="noopener noreferrer"
        className="flex h-[52px] items-center justify-center gap-2 rounded-full bg-accent font-semibold text-on-accent transition hover:brightness-95"
      >
        <NavigationIcon className="size-[18px]" />
        Directions
      </a>
      {onShowAnother && <ShowOtherPlacesButton onClick={onShowAnother} busy={busy} noMoreLeft={noMoreLeft} />}
    </div>
  );
}

// "Show other places": a new main pick AND new alternatives, none shown before. Plural on purpose: under the
// alternatives, "Show another" could sound like it only swaps those two (Luka, 2026-11-11).
// Nothing else fits: no dead button, a short note in its place saying why. (It used to sit under the card, out of
// sight on wide screens: Luka, 1 a.m., saw no alternatives and no button, and no reason.)
function ShowOtherPlacesButton({ onClick, busy, noMoreLeft }: { onClick: () => void; busy: boolean; noMoreLeft: boolean }) {
  if (noMoreLeft) return <p className="text-center text-sm text-muted">That&apos;s everything that fits and is open right now.</p>;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className="h-[52px] w-full rounded-full border border-ink/70 bg-card font-semibold transition hover:bg-chip disabled:opacity-40"
    >
      Show other places
    </button>
  );
}

/** Phones (narrow card): the button under the alternatives, the whole width. Hidden where the card is wide. */
export function ShowOtherPlaces({ onClick, busy = false, noMoreLeft = false }: { onClick: () => void; busy?: boolean; noMoreLeft?: boolean }) {
  return (
    // The same width test as the card (@2xl on a @container): wide → the button is inside the card already
    <div className="@container">
      <div className="mt-4 @2xl:hidden">
        <ShowOtherPlacesButton onClick={onClick} busy={busy} noMoreLeft={noMoreLeft} />
      </div>
    </div>
  );
}

function OpenBadge({ isOpen }: { isOpen?: boolean }) {
  if (isOpen === undefined) return null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-card px-2.5 py-1 text-xs font-semibold">
      <span className={`size-1.5 rounded-full ${isOpen ? "bg-emerald-600" : "bg-muted"}`} />
      {isOpen ? "Open now" : "Closed now"}
    </span>
  );
}

// Short tags built only from facts in places.json (never invented).
function getTags(place: Place): string[] {
  const tags: string[] = [];
  if (place.vibe === "calm") tags.push("Calm");
  if (place.vibe === "lively") tags.push("Lively");
  if (place.view) tags.push("Nice view");
  if (place.setting === "outdoor") tags.push("Outdoors");
  if (place.setting === "both") tags.push("Indoor & outdoor");
  if (place.goodInEvening) tags.push("Good in the evening");
  return tags.slice(0, 3);
}

/** "Inside": the venues of a big space as small chips. The AI's choice comes first, in the accent colour. */
function InsideSpots({ spots, chosen }: { spots: NonNullable<Place["spots"]>; chosen: string | null }) {
  const ordered = chosen ? [...spots].sort((a, b) => Number(b.name === chosen) - Number(a.name === chosen)) : spots;
  return (
    <div>
      <h3 className="mt-4 text-xs font-semibold uppercase tracking-wider text-muted">Inside</h3>
      <ul className="mt-2 flex flex-wrap gap-2">
        {ordered.map((s) => (
          <li
            key={s.name}
            title={s.kind}
            className={`rounded-full px-3 py-1.5 text-sm ${s.name === chosen ? "bg-accent font-medium text-on-accent" : "bg-chip text-ink"}`}
          >
            {s.name}
            {s.name === chosen && <span className="font-normal"> · {s.kind}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * "What people say": closed by default, so the card stays light. The good and the bad from the place's reviews,
 * in our own words (pros/cons in places.json; Google's terms don't allow copying review texts), and a link to
 * read them all on Google Maps.
 */
function WhatPeopleSay({ place }: { place: Place }) {
  if (place.pros.length === 0 && place.cons.length === 0) return null;
  return (
    <details className="group mt-4 border-t border-line">
      <summary data-track="reviews" className="flex min-h-11 cursor-pointer list-none items-center gap-2 pt-3 [&::-webkit-details-marker]:hidden">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted">What people say</span>
        <span className="flex items-center gap-1 text-sm">
          <StarIcon className="size-3.5" />
          <span className="font-semibold">{place.rating}</span>
          <span className="text-muted">· {place.reviewCount} reviews</span>
        </span>
        <ChevronRightIcon className="ml-auto size-4 text-muted transition group-open:rotate-90" />
      </summary>
      <ul className="mt-2 space-y-1.5 text-sm leading-relaxed">
        {place.pros.slice(0, 3).map((text) => (
          <li key={text} className="flex gap-2">
            <span aria-label="Good:" className="font-semibold text-ink">+</span>
            <span>{text}</span>
          </li>
        ))}
        {place.cons.slice(0, 2).map((text) => (
          <li key={text} className="flex gap-2 text-muted">
            <span aria-label="Not so good:" className="font-semibold">−</span>
            <span>{text}</span>
          </li>
        ))}
      </ul>
      <a
        href={place.mapsUrl}
        data-track="google_reviews"
        target="_blank"
        rel="noopener noreferrer"
        className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-medium underline-offset-4 hover:underline"
      >
        All reviews on Google Maps
        <ChevronRightIcon className="size-4" />
      </a>
    </details>
  );
}

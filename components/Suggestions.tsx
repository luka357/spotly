import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { tbilisiTime } from "@/lib/hours";
import { suggestionsFor } from "@/lib/suggestions";
import { getWeather } from "@/lib/weather";

// The suggestion chips on Home, chosen for right now: time of day, weekend, weather (lib/suggestions.ts).
// `first`: the "Use my location" pill (LocationPicker), as the first chip, so it takes no extra room on phones.
// Phones show 4 chips next to it (3 on very short screens); while its area or transport buttons are open they take a full row
// and fewer chips show, so Home still fits on one screen without scrolling.
// A chip is a ready-made message: tapping it opens the chat with that text.
// The same chips on phones and computers (Luka, 2026-11-03).
export function Suggestions({ first }: { first?: ReactNode }) {
  return (
    // While the time and weather are worked out, the classic chips keep the layout from jumping
    <Suspense fallback={<ChipList first={first} chips={["Quiet spot to work", "First date, nice view", "Cheap date idea", "Something fun with friends", "Drinks with friends tonight"]} />}>
      <CurrentSuggestions first={first} />
    </Suspense>
  );
}

async function CurrentSuggestions({ first }: { first?: ReactNode }) {
  await connection(); // the current time must be read per request, not at build time
  const weather = await getWeather();
  const { dayIndex, minutes } = tbilisiTime(new Date());
  const chips = suggestionsFor({
    minutes,
    dayIndex,
    weather: weather && { kind: weather.kind, temperature: weather.temperature, isDay: weather.isDay },
  });
  return <ChipList first={first} chips={chips} />;
}

function ChipList({ chips, first }: { chips: string[]; first?: ReactNode }) {
  return (
    <ul className="mt-3 flex flex-wrap gap-1.5 max-sm:[&>li:nth-child(n+6)]:hidden short:[&>li:nth-child(n+5)]:hidden max-sm:[main:has([data-picker-row])_&>li:nth-child(n+5)]:hidden short:[main:has([data-picker-row])_&>li:nth-child(n+4)]:hidden sm:mt-6 sm:max-w-[620px] sm:justify-center sm:gap-2.5" aria-label="Suggestions">
      {first && <li className="has-[[data-picker-row]]:w-full has-[[data-picker-row]]:min-w-0">{first}</li>}
      {chips.map((text) => (
        <li key={text}>
          <Link
            href={`/chat?q=${encodeURIComponent(text)}`}
            data-track="suggestion"
            className="flex h-11 items-center rounded-full border border-line bg-chip px-3 text-[13px] transition hover:bg-line sm:bg-transparent sm:px-4 sm:text-base"
          >
            {text}
          </Link>
        </li>
      ))}
    </ul>
  );
}

import Link from "next/link";
import { Footer } from "@/components/Footer";
import { Suggestions } from "@/components/Suggestions";
import { HomeIntro } from "@/components/HomeIntro";
import { TimeOfDay } from "@/components/TimeOfDay";
import { Wordmark } from "@/components/Wordmark";
import { WeatherChip } from "@/components/WeatherChip";
import { MicIcon } from "@/components/icons";


// Layout notes:
// - Tailwind classes without a prefix apply to phones first ("mobile-first").
// - `sm:` classes apply from 640px wide and up (tablets, laptops).
export default function Home() {
  return (
    // Phones: everything on one screen, no scrolling (Luka, 2026-11-06). `h-dvh` is the height you can really see,
    // without Safari's bars. Very short screens (`short:`, see globals.css) shrink the headline and the talk button.
    <div className="mx-auto flex h-dvh w-full max-w-[1264px] flex-col px-5 pb-2 pt-4 sm:h-auto sm:min-h-dvh sm:px-8 sm:pb-6 sm:pt-6">
      <header className="flex items-center justify-between">
        <Wordmark />
        <WeatherChip />
      </header>

      <main className="flex flex-1 flex-col sm:items-center sm:text-center">
        {/*
          Two invisible "springs" (spacers) above and below the main content share the free space.
          2 parts above, 3 parts below: the content sits slightly above the true middle
          (the "optical center"), which looks more balanced to the eye.
        */}
        <div aria-hidden="true" className="min-h-2 flex-[2] sm:min-h-8" />

        <div className="flex flex-col sm:items-center">
          <TimeOfDay className="text-sm font-medium text-muted" />

          {/* The headline and the input, whose hint answers the headline */}
          <HomeIntro />

          {/* Chips that fit right now: time of day, weekend, weather (components/Suggestions.tsx) */}
          <Suggestions />
        </div>

        <div aria-hidden="true" className="min-h-2 flex-[3] sm:min-h-8" />

        {/* On phones the big talk button sits at the bottom, within thumb reach. */}
        <div className="flex flex-col items-center gap-1.5 sm:hidden">
          <Link
            href="/chat?talk=1"
            aria-label="Talk to Spotly"
            className="grid size-[76px] place-items-center rounded-full bg-accent text-ink ring-8 ring-accent/15 transition active:scale-95 short:size-14 short:ring-4"
          >
            <MicIcon className="size-7 short:size-6" />
          </Link>
          <span className="mt-1 text-sm font-medium text-muted short:hidden">Tap to talk</span>
        </div>
      </main>

      <div className="mt-3 sm:mt-6">
        <Footer />
      </div>
    </div>
  );
}

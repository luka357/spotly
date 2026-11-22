import { ForgetChat } from "@/components/ForgetChat";
import { Footer } from "@/components/Footer";
import { Suggestions } from "@/components/Suggestions";
import { HomeIntro } from "@/components/HomeIntro";
import { LocationPicker } from "@/components/LocationPicker";
import { TimeOfDay } from "@/components/TimeOfDay";
import { Wordmark } from "@/components/Wordmark";
import { WeatherChip } from "@/components/WeatherChip";
import { MicIcon } from "@/components/icons";
import { TalkLink } from "@/components/TalkLink";
import { ThemeToggle } from "@/components/ThemeToggle";


// Layout notes:
// - Tailwind classes without a prefix apply to phones first ("mobile-first").
// - `sm:` classes apply from 640px wide and up (tablets, laptops).
export default function Home() {
  return (
    // Phones: everything on one screen, no scrolling (Luka, 2026-11-06). `h-dvh` is the height you can really see,
    // without Safari's bars. Very short screens (`short:`, see globals.css) shrink the headline and the talk button.
    <div className="mx-auto flex h-dvh w-full max-w-[1264px] flex-col px-5 pb-2 pt-4 sm:h-auto sm:min-h-dvh sm:px-8 sm:pb-6 sm:pt-6 low:pb-3 low:pt-4">
      {/* `low:` (globals.css): a laptop with a low window gets less empty space, so Home still fits without scrolling */}
      {/* Opening animation (globals.css): each part rises in softly, a moment after the one above it */}
      <ForgetChat />
      <header className="intro-in flex items-center justify-between">
        <Wordmark />
        <div className="flex items-center gap-2">
          <WeatherChip />
          <ThemeToggle />
        </div>
      </header>

      <main className="flex flex-1 flex-col sm:items-center sm:text-center">
        {/*
          Two invisible "springs" (spacers) above and below the main content share the free space.
          2 parts above, 3 parts below: the content sits slightly above the true middle
          (the "optical center"), which looks more balanced to the eye.
        */}
        <div aria-hidden="true" className="min-h-2 flex-[2] sm:min-h-8 low:min-h-3" />

        <div className="flex flex-col sm:items-center">
          <div className="intro-in flex flex-col [animation-delay:70ms] sm:items-center">
            <TimeOfDay className="text-sm font-medium text-muted" />
          </div>

          {/* The headline and the input, whose hint answers the headline */}
          <div className="intro-in flex w-full flex-col [animation-delay:140ms] sm:items-center">
            <HomeIntro />
          </div>

          {/* Chips that fit right now: time of day, weekend, weather (components/Suggestions.tsx) */}
          <div className="intro-in flex w-full flex-col [animation-delay:240ms] sm:items-center">
            {/* The first chip is "Use my location" (step 6): asked only after a tap, kept in page memory for the chat */}
            <Suggestions first={<LocationPicker centered />} />
          </div>
        </div>

        <div aria-hidden="true" className="min-h-2 flex-[3] sm:min-h-8 low:min-h-3" />

        {/* On phones the big talk button sits at the bottom, within thumb reach. */}
        <div className="intro-pop flex flex-col items-center gap-1.5 [animation-delay:340ms] sm:hidden">
          <TalkLink className="grid size-[72px] place-items-center rounded-full bg-accent text-on-accent ring-8 ring-accent/15 transition active:scale-95 short:size-14 short:ring-4"
          >
            <MicIcon className="size-7 short:size-6" />
          </TalkLink>
          <span className="mt-1 text-sm font-medium text-muted short:hidden">Tap to talk</span>
        </div>
      </main>

      <div className="intro-fade mt-3 [animation-delay:420ms] sm:mt-6 low:mt-3">
        <Footer />
      </div>
    </div>
  );
}

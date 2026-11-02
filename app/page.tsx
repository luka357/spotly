import { Suspense } from "react";
import Form from "next/form";
import Link from "next/link";
import { Footer } from "@/components/Footer";
import { DefaultHeadline, RandomHeadline } from "@/components/Headline";
import { TimeOfDay } from "@/components/TimeOfDay";
import { Wordmark } from "@/components/Wordmark";
import { WeatherChip } from "@/components/WeatherChip";
import { ArrowRightIcon, MicIcon } from "@/components/icons";

// Example prompts shown as chips under the input.
// `wideOnly` chips are hidden on phones to keep the screen short (as in the design).
const suggestions = [
  { text: "Quiet spot to work" },
  { text: "First date, nice view" },
  { text: "Cheap date idea" }, // shows off that Spotly thinks about budget
  { text: "Something fun with friends" },
  { text: "Rainy day, somewhere cozy", wideOnly: true },
];

// Layout notes:
// - Tailwind classes without a prefix apply to phones first ("mobile-first").
// - `sm:` classes apply from 640px wide and up (tablets, laptops).
export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-[1264px] flex-1 flex-col px-5 pb-6 pt-5 sm:px-8 sm:pt-6">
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
        <div aria-hidden="true" className="min-h-8 flex-[2]" />

        <div className="flex flex-col sm:items-center">
          <TimeOfDay className="text-sm font-medium text-muted" />

          <Suspense fallback={<DefaultHeadline />}>
            <RandomHeadline />
          </Suspense>

          <p className="mt-3 max-w-md text-lg leading-snug text-muted">
            Tell me how you feel or what you need. I&apos;ll find the right place
            <span className="hidden sm:inline"> in Tbilisi</span>.
          </p>

          {/*
            <Form> from Next.js: on submit it opens /chat?q=<your message> without a full page reload.
            The chat page then sends the message to Spotly.
          */}
          <Form
            action="/chat"
            className="mt-7 flex h-15 w-full max-w-[720px] items-center gap-2 rounded-full border border-line bg-card pl-5 pr-2 shadow-soft sm:h-[70px] sm:pl-6 sm:pr-2.5">
            <label htmlFor="message" className="sr-only">
              Your mood, plans and who you&apos;re with
            </label>
            <input
              id="message"
              name="q"
              type="text"
              required
              maxLength={500}
              autoComplete="off"
              placeholder="Calm place with a view, me and a friend..."
              className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted sm:text-lg"
            />
            {/* On wide screens the talk button sits inside the input. */}
            <button
              type="button"
              aria-label="Talk to Spotly"
              className="hidden size-[52px] shrink-0 place-items-center rounded-full bg-accent text-ink transition hover:brightness-95 sm:grid"
            >
              <MicIcon className="size-5" />
            </button>
            <button
              type="submit"
              aria-label="Send"
              className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-card transition hover:opacity-85 sm:size-[52px]"
            >
              <ArrowRightIcon className="size-5" />
            </button>
          </Form>

          <ul className="mt-6 flex flex-wrap gap-2 sm:max-w-[620px] sm:justify-center sm:gap-2.5" aria-label="Suggestions">
            {suggestions.map(({ text, wideOnly }) => (
              <li key={text} className={wideOnly ? "hidden sm:block" : undefined}>
                {/* A chip is a ready-made message: it opens the chat with this text. */}
                <Link
                  href={`/chat?q=${encodeURIComponent(text)}`}
                  className="flex h-11 items-center rounded-full border border-line bg-chip px-4 text-sm transition hover:bg-line sm:bg-transparent sm:text-base"
                >
                  {text}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div aria-hidden="true" className="min-h-8 flex-[3]" />

        {/* On phones the big talk button sits at the bottom, within thumb reach. */}
        <div className="flex flex-col items-center gap-1.5 sm:hidden">
          <button
            type="button"
            aria-label="Talk to Spotly"
            className="grid size-[88px] place-items-center rounded-full bg-accent text-ink ring-[10px] ring-accent/15 transition active:scale-95"
          >
            <MicIcon className="size-8" />
          </button>
          <span className="text-sm font-medium text-muted">Tap to talk</span>
        </div>
      </main>

      <div className="mt-6">
        <Footer />
      </div>
    </div>
  );
}

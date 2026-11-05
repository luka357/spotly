import { Suspense } from "react";
import Form from "next/form";
import Link from "next/link";
import { connection } from "next/server";
import { ArrowRightIcon, MicIcon } from "./icons";

// The top of Home: a random question as the headline, and the input below it, whose hint answers
// that question (Luka, 2026-11-06). The conversation starts on the first screen.
// Hints stay short (about 22 characters at most) so a phone never cuts them off.
export const INTROS: { lines: [string, string]; hint: string }[] = [
  { lines: ["Where to,", "right now?"], hint: "Somewhere cozy..." },
  { lines: ["So, where", "are we going?"], hint: "Somewhere fun..." },
  { lines: ["Where should", "we go?"], hint: "Somewhere quiet..." },
  { lines: ["Where to", "next?"], hint: "A rooftop, maybe..." },
  { lines: ["Feel like", "going out?"], hint: "Yes, with friends..." },
  { lines: ["Where's the", "move today?"], hint: "Drinks and music..." },
  { lines: ["Couch or", "city?"], hint: "City, obviously..." },
  { lines: ["Bored? Let's", "fix that."], hint: "Surprise me..." },
  { lines: ["Need a change", "of scene?"], hint: "Yes, take me out..." },
  { lines: ["Up for a little", "adventure?"], hint: "Always. Lead the way..." },
];

export function HomeIntro() {
  return (
    <Suspense fallback={<IntroContent intro={INTROS[0]} />}>
      <RandomIntro />
    </Suspense>
  );
}

// `await connection()` tells Next.js to run this at request time, not once at build time.
// Without it, everyone would get the same "random" headline that was picked during the build.
async function RandomIntro() {
  await connection();
  return <IntroContent intro={pickIntro()} />;
}

function pickIntro() {
  return INTROS[Math.floor(Math.random() * INTROS.length)];
}

function IntroContent({ intro }: { intro: (typeof INTROS)[number] }) {
  return (
    <>
      <h1 className="mt-2 font-display text-[44px] font-bold leading-[1.02] tracking-[-0.04em] short:text-[36px] sm:mt-3 sm:text-7xl">
        {/* Phones break between the two lines, wide screens show one line */}
        {intro.lines[0]} <br className="sm:hidden" />
        {intro.lines[1]}
      </h1>

      {/* Wide screens only: on phones the room goes to the chips */}
      <p className="mt-3 hidden max-w-md text-lg leading-snug text-muted sm:block">
        Tell me how you feel or what you need. I&apos;ll find the right place in Tbilisi.
      </p>

      {/*
        <Form> from Next.js: on submit it opens /chat?q=<your message> without a full page reload.
        The chat page then sends the message to Spotly.
      */}
      <Form
        action="/chat"
        className="mt-4 flex h-14 w-full max-w-[720px] items-center gap-2 rounded-full border border-line bg-card pl-5 pr-2 shadow-soft sm:mt-7 sm:h-[70px] sm:pl-6 sm:pr-2.5"
      >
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
          placeholder={intro.hint}
          className="min-w-0 flex-1 truncate bg-transparent text-base outline-none placeholder:text-muted sm:text-lg"
        />
        {/* On wide screens the talk button sits inside the input. It opens the chat already listening. */}
        <Link
          href="/chat?talk=1"
          aria-label="Talk to Spotly"
          className="hidden size-[52px] shrink-0 place-items-center rounded-full bg-accent text-ink transition hover:brightness-95 sm:grid"
        >
          <MicIcon className="size-5" />
        </Link>
        <button
          type="submit"
          aria-label="Send"
          className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-card transition hover:opacity-85 sm:size-[52px]"
        >
          <ArrowRightIcon className="size-5" />
        </button>
      </Form>
    </>
  );
}

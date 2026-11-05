import { connection } from "next/server";

// Each headline is two lines: phones break between them, wide screens show one line.
// Keep them short questions about "where to go now" — same meaning, different mood.
const headlines: [string, string][] = [
  ["Where to,", "right now?"],
  ["So, where", "are we going?"],
  ["Where should", "we go?"],
  ["Where to", "next?"],
  ["Feel like", "going out?"],
  ["Where's the", "move today?"],
  ["Couch or", "city?"],
  ["Bored? Let's", "fix that."],
  ["Need a change", "of scene?"],
  ["Up for a little", "adventure?"],
];

const headlineClass =
  "mt-2 font-display text-[44px] font-bold leading-[1.02] tracking-[-0.04em] short:text-[36px] sm:mt-3 sm:text-7xl";

function HeadlineText({ lines }: { lines: [string, string] }) {
  return (
    <h1 className={headlineClass}>
      {lines[0]} <br className="sm:hidden" />
      {lines[1]}
    </h1>
  );
}

function pickRandomHeadline() {
  return headlines[Math.floor(Math.random() * headlines.length)];
}

// Shows a random headline on every page load.
// `await connection()` tells Next.js to run this at request time, not once at build time.
// Without it, everyone would get the same "random" headline that was picked during the build.
export async function RandomHeadline() {
  await connection();
  return <HeadlineText lines={pickRandomHeadline()} />;
}

// Shown for a split second while the random headline is being prepared (see <Suspense> in page.tsx).
export function DefaultHeadline() {
  return <HeadlineText lines={headlines[0]} />;
}

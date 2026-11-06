import Link from "next/link";

// The "spotly" logo: Inter Tight text followed by an orange accent dot.
// Like on most sites, clicking the logo takes you back to the Home page.
export function Wordmark() {
  return (
    <Link href="/" aria-label="Spotly, back to Home" className="rounded-md font-display text-2xl font-bold tracking-[0.002em]">
      spotly<span className="intro-dot inline-block text-accent">.</span>
    </Link>
  );
}

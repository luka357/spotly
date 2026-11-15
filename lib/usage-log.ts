// Anonymous usage notes for the friends' tests: what people ask, what Spotly showed, what they tap.
// Saved in a Supabase table ("events") with a plain fetch, no library. Server only: the secret key never
// reaches the browser (CLAUDE.md, rule 5). No names, no IP, no device details: a visit is a random ID.
//
// Only the live site writes (Vercel's "production"), so our own local tests don't mix in.
// Locally you can switch it on with USAGE_LOG=on in .env.local.
// Logging must never break Spotly: every error is swallowed.

export type UsageEvent = {
  visit: string; // random ID made in the browser, one per visit
  type: "open" | "turn" | "tap";
  data: Record<string, unknown>;
};

/** true = we have a Supabase project and this is the live site (or logging is switched on locally). */
export function usageLogIsOn(): boolean {
  const configured = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);
  const live = process.env.VERCEL_ENV === "production" || process.env.USAGE_LOG === "on";
  return configured && live;
}

/** "https://abc.supabase.co/rest/v1/" → "https://abc.supabase.co": works however the URL was copied. */
export function supabaseBase(url: string): string {
  return new URL(url).origin;
}

/**
 * true = a robot, not a person: Vercel opens every new version of the site in a headless browser to take a
 * screenshot (two "open"s ~20 s after each deploy), and link previews and search engines visit too.
 */
export function isRobot(request: Request): boolean {
  const agent = request.headers.get("user-agent") ?? "";
  return !agent || /headless|bot|crawl|spider|preview|vercel|lighthouse|puppeteer|playwright/i.test(agent);
}

/** A visit ID from the browser: random letters, digits and dashes only. Anything else → null. */
export function readVisit(raw: unknown): string | null {
  return typeof raw === "string" && /^[a-z0-9-]{8,40}$/.test(raw) ? raw : null;
}

/** Adds the browser's ID (same on every visit, lib/track.ts) to the saved data, when it's a valid one. */
export function withBrowser(data: Record<string, unknown>, raw: unknown): Record<string, unknown> {
  const browser = readVisit(raw);
  return browser ? { ...data, browser } : data;
}

export async function logUsage(event: UsageEvent): Promise<void> {
  if (!usageLogIsOn()) return;
  try {
    const response = await fetch(`${supabaseBase(process.env.SUPABASE_URL!)}/rest/v1/events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: process.env.SUPABASE_SECRET_KEY!,
        Authorization: `Bearer ${process.env.SUPABASE_SECRET_KEY}`,
        Prefer: "return=minimal", // we don't need the saved row back
      },
      body: JSON.stringify(event),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) console.error("usage log failed:", response.status);
  } catch (error) {
    console.error("usage log failed:", error instanceof Error ? error.message : error);
  }
}

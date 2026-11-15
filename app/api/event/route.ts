import { after } from "next/server";
import { isRateLimited } from "@/lib/rate-limit";
import { isRobot, logUsage, readVisit, withBrowser } from "@/lib/usage-log";

// POST /api/event: the browser tells us a page opened or something was tapped (lib/track.ts).
// Only the names below are accepted, so nobody can fill our table with anything else.
const TAPS = [
  "directions", // "Directions" button: they're going!
  "map", // the small map → Google Maps
  "alternative", // an "Also worth a look" card
  "reviews", // opened or closed "What people say"
  "google_reviews", // "All reviews on Google Maps"
  "after", // "After this: ... min walk"
  "suggestion", // a suggestion chip on Home
  "talk", // the big talk button on Home
  "back", // "Back to ...": the place shown before
];

export async function POST(request: Request) {
  if (isRateLimited(request, "event", 60)) return new Response(null, { status: 429 });
  if (isRobot(request)) return new Response(null, { status: 204 }); // not a person: nothing to note
  const body = await request.json().catch(() => null);
  const visit = readVisit(body?.visit);
  if (!visit) return new Response(null, { status: 400 });

  let data: Record<string, unknown>;
  if (body.type === "open") {
    data = { page: body.page === "/chat" ? "/chat" : "/", wide: body.wide === true };
  } else if (body.type === "tap" && TAPS.includes(body.what)) {
    data = { what: body.what, place: typeof body.place === "string" ? body.place.slice(0, 80) : null };
  } else {
    return new Response(null, { status: 400 });
  }

  // Saved after the answer is sent: tapping never waits for the database
  after(() => logUsage({ visit, type: body.type, data: withBrowser(data, body.browser) }));
  return new Response(null, { status: 204 });
}

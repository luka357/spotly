import { transcribe } from "@/lib/ai";
import { readAudio } from "@/lib/audio";
import { places } from "@/lib/places";
import { isRateLimited } from "@/lib/rate-limit";

// POST /api/transcribe { audio }: turns a voice recording into text, on the server (the key stays here).
// For browsers without live captions in the user's language, like Safari on iPhone with Georgian:
// the text then goes to /api/chat like a typed message. { text: "" } = nobody said anything.

const MAX_REQUESTS_PER_MINUTE = 6;
// The names Gemini may hear ("Zeche", "Fabrika"...): it writes them right instead of guessing
const PLACE_NAMES = places.map((place) => place.name);

export const maxDuration = 30;

export async function POST(request: Request) {
  if (isRateLimited(request, "transcribe", MAX_REQUESTS_PER_MINUTE)) return new Response(null, { status: 429 });

  const body = await request.json().catch(() => null);
  const audio = readAudio(body?.audio);
  if (!audio) return new Response(null, { status: 400 });

  const text = await transcribe(audio, PLACE_NAMES);
  if (text === null) return new Response(null, { status: 503 });
  return Response.json({ text });
}

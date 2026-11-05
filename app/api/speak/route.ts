import { speak } from "@/lib/ai";
import { isRateLimited } from "@/lib/rate-limit";

// POST /api/speak { text }: Spotly's answer as speech (a WAV file), made by Gemini on the server
// so the key never reaches the browser. If it fails, the browser just shows the text (no sound).

const MAX_TEXT_LENGTH = 600; // Spotly's reply + "why this place" is a few sentences
const MAX_REQUESTS_PER_MINUTE = 6;

export const maxDuration = 45; // two text-to-speech models, max 20 s each

export async function POST(request: Request) {
  if (isRateLimited(request, "speak", MAX_REQUESTS_PER_MINUTE)) return new Response(null, { status: 429 });

  const body = await request.json().catch(() => null);
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (!text || text.length > MAX_TEXT_LENGTH) return new Response(null, { status: 400 });

  const audio = await speak(text);
  if (!audio) return new Response(null, { status: 503 });

  return new Response(audio, { headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" } });
}

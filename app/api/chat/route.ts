import { askAi } from "@/lib/ai";
import { readAudio } from "@/lib/audio";
import { runTurn, type ChatReply, type TurnMessage } from "@/lib/chat";
import { spotlyText } from "@/lib/language";
import { places } from "@/lib/places";
import { isRateLimited } from "@/lib/rate-limit";
import { getWeather } from "@/lib/weather";

// POST /api/chat: one turn of the conversation. Runs only on the server,
// so the Gemini key never reaches the browser (CLAUDE.md, rule 5).
//
// Guardrails (CLAUDE.md, rule 4):
const MAX_MESSAGE_LENGTH = 500; // characters per message
const MAX_USER_TURNS = 10; // user messages per conversation
const MAX_REQUESTS_PER_MINUTE = 5; // per visitor (Gemini's free tier allows ~5 a minute in total)

// Several models in a row, at most 45 s in total (lib/ai.ts). Vercel stops a function after this many seconds.
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const messages = readMessages(body?.messages);
  if (!messages) return reply({ reply: "I couldn't read that message. Please try again." }, 400);
  const lastText = messages[messages.length - 1].text; // our own texts follow the user's language

  if (isRateLimited(request, "chat", MAX_REQUESTS_PER_MINUTE)) return reply({ reply: spotlyText("tooFast", lastText) }, 429);

  if (messages.filter((m) => m.role === "user").length > MAX_USER_TURNS) {
    return reply({ reply: spotlyText("tooLong", lastText) });
  }

  const excludeIds = readIds(body?.excludeIds);

  const result = await runTurn({
    messages,
    excludeIds,
    places,
    now: new Date(),
    weather: await getWeather(),
    ask: askAi,
    voiceLanguage: body?.voiceLanguage === "ka" ? "ka" : "en",
    lastPickId: typeof body?.lastPickId === "string" ? body.lastPickId : undefined,
    shownIds: readIds(body?.shownIds),
  });
  return reply(result);
}

/** A list of place IDs from the browser. Unknown IDs do no harm: they just don't match any place. */
function readIds(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((id: unknown): id is string => typeof id === "string").slice(0, 60) : [];
}

function reply(data: ChatReply, status = 200) {
  return Response.json(data, { status });
}

/** Checks the conversation sent by the browser. Never trust what comes from outside. */
function readMessages(raw: unknown): TurnMessage[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_USER_TURNS * 3) return null;

  const messages: TurnMessage[] = [];
  for (const [i, m] of raw.entries()) {
    if (typeof m?.text !== "string") return null;
    const text = m.text.trim();
    // Only the newest message may be a recording (older ones were already written down)
    const audio = i === raw.length - 1 ? readAudio(m.audio) : null;
    if (!text && !audio) return null;

    if (m.role === "user") {
      if (text.length > MAX_MESSAGE_LENGTH) return null;
      messages.push(audio ? { role: "user", text: "", audio } : { role: "user", text });
    } else if (m.role === "assistant") {
      // Spotly's own earlier replies: shortened, not rejected
      const question = typeof m.question === "string" ? m.question.slice(0, MAX_MESSAGE_LENGTH) : undefined;
      messages.push({ role: "assistant", text: text.slice(0, MAX_MESSAGE_LENGTH * 2), question });
    } else return null;
  }
  // The last message must be the user's: that's what we answer.
  return messages[messages.length - 1].role === "user" ? messages : null;
}

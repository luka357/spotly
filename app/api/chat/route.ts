import { askAi } from "@/lib/ai";
import { runTurn, type ChatReply, type TurnMessage } from "@/lib/chat";
import { spotlyText } from "@/lib/language";
import { places } from "@/lib/places";
import { getWeather } from "@/lib/weather";

// POST /api/chat: one turn of the conversation. Runs only on the server,
// so the Gemini key never reaches the browser (CLAUDE.md, rule 5).
//
// Guardrails (CLAUDE.md, rule 4):
const MAX_MESSAGE_LENGTH = 500; // characters per message
const MAX_USER_TURNS = 10; // user messages per conversation
const MAX_REQUESTS_PER_MINUTE = 5; // per visitor (Gemini's free tier allows ~5 a minute in total)

// Up to two Gemini calls (flash, then lite) of max 25 s each. Vercel stops a function after this many seconds.
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const messages = readMessages(body?.messages);
  if (!messages) return reply({ reply: "I couldn't read that message. Please try again." }, 400);
  const lastText = messages[messages.length - 1].text; // our own texts follow the user's language

  if (isRateLimited(clientIp(request))) return reply({ reply: spotlyText("tooFast", lastText) }, 429);

  if (messages.filter((m) => m.role === "user").length > MAX_USER_TURNS) {
    return reply({ reply: spotlyText("tooLong", lastText) });
  }

  const excludeIds = Array.isArray(body?.excludeIds)
    ? body.excludeIds.filter((id: unknown): id is string => typeof id === "string").slice(0, 50)
    : [];

  const result = await runTurn({
    messages,
    excludeIds,
    places,
    now: new Date(),
    weather: await getWeather(),
    ask: askAi,
  });
  return reply(result);
}

function reply(data: ChatReply, status = 200) {
  return Response.json(data, { status });
}

/** Checks the conversation sent by the browser. Never trust what comes from outside. */
function readMessages(raw: unknown): TurnMessage[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_USER_TURNS * 3) return null;

  const messages: TurnMessage[] = [];
  for (const m of raw) {
    if (typeof m?.text !== "string") return null;
    const text = m.text.trim();
    if (!text) return null;

    if (m.role === "user") {
      if (text.length > MAX_MESSAGE_LENGTH) return null;
      messages.push({ role: "user", text });
    } else if (m.role === "assistant") {
      // Spotly's own earlier replies: shortened, not rejected
      const question = typeof m.question === "string" ? m.question.slice(0, MAX_MESSAGE_LENGTH) : undefined;
      messages.push({ role: "assistant", text: text.slice(0, MAX_MESSAGE_LENGTH * 2), question });
    } else return null;
  }
  // The last message must be the user's: that's what we answer.
  return messages[messages.length - 1].role === "user" ? messages : null;
}

// ---------- Requests per minute ----------
// A simple counter in memory: visitor IP → times of their recent requests.
// Good enough for a proof of concept. (On Vercel each server instance has its own memory,
// so the limit is per instance, not perfectly global.)

const recentRequests = new Map<string, number[]>();

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const lastMinute = (recentRequests.get(ip) ?? []).filter((time) => now - time < 60_000);
  if (lastMinute.length >= MAX_REQUESTS_PER_MINUTE) return true;
  lastMinute.push(now);
  recentRequests.set(ip, lastMinute);
  return false;
}

function clientIp(request: Request): string {
  // Vercel puts the visitor's IP first in this header
  return request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
}

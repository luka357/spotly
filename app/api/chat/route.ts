import { after } from "next/server";
import { askAi, type AiTry } from "@/lib/ai";
import { readAudio } from "@/lib/audio";
import { runTurn, type ChatReply, type TurnMessage } from "@/lib/chat";
import { spotlyText } from "@/lib/language";
import { readFrom } from "@/lib/location";
import { readRecentIds } from "@/lib/recent-picks";
import { readTransport } from "@/lib/transport";
import { places } from "@/lib/places";
import { isRateLimited } from "@/lib/rate-limit";
import { isRobot, logUsage, readVisit, withBrowser } from "@/lib/usage-log";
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

// What the browser sends. Everything is `unknown` until we've checked it.
type ChatBody = {
  messages?: unknown;
  excludeIds?: unknown;
  shownIds?: unknown;
  lastPickId?: unknown;
  voiceLanguage?: unknown;
  voice?: unknown; // the user spoke (live captions)
  visit?: unknown; // random visit ID for the usage notes
  browser?: unknown; // random browser ID, the same on every visit (lib/track.ts)
  recentIds?: unknown; // the last main places this browser was shown (variety): never logged
  transport?: unknown; // how they'll go: foot, bus, taxi, car (lib/transport.ts); anything else → Skip (taxi)
  from?: unknown; // where the user is { lat, lng }, for this answer only: never logged (lib/location.ts)
} | null;

export async function POST(request: Request) {
  const body: ChatBody = await request.json().catch(() => null);
  const messages = readMessages(body?.messages);
  if (!messages) return reply({ reply: "I couldn't read that message. Please try again." }, 400);

  const startedAt = Date.now();
  const tries: AiTry[] = []; // every Gemini model tried for this answer, for the usage notes
  const result = await answer(request, body, messages, tries);
  const seconds = Math.round((Date.now() - startedAt) / 100) / 10;
  // Usage notes for the friends' tests (lib/usage-log.ts), saved after the answer is sent, so nobody waits
  const visit = readVisit(body?.visit);
  if (visit && !isRobot(request)) {
    after(() => logUsage({ visit, type: "turn", data: withBrowser({ ...describeTurn(body, messages, result.data), seconds, ...describeTries(tries) }, body?.browser) }));
  }
  return reply(result.data, result.status);
}

async function answer(request: Request, body: ChatBody, messages: TurnMessage[], tries: AiTry[]): Promise<{ data: ChatReply; status: number }> {
  const lastText = messages[messages.length - 1].text; // our own texts follow the user's language

  if (isRateLimited(request, "chat", MAX_REQUESTS_PER_MINUTE)) return { data: { reply: spotlyText("tooFast", lastText) }, status: 429 };

  if (messages.filter((m) => m.role === "user").length > MAX_USER_TURNS) {
    return { data: { reply: spotlyText("tooLong", lastText) }, status: 200 };
  }

  const excludeIds = readIds(body?.excludeIds);
  const from = readFrom(body?.from);

  const result = await runTurn({
    messages,
    excludeIds,
    places,
    now: new Date(),
    weather: await getWeather(),
    ask: (input) => askAi(input, tries),
    voiceLanguage: body?.voiceLanguage === "ka" ? "ka" : "en",
    lastPickId: typeof body?.lastPickId === "string" ? body.lastPickId : undefined,
    shownIds: readIds(body?.shownIds),
    // Where the user is and how they'll go: used for this answer and then forgotten. No transport → taxi limit.
    reach: from ? { from, transport: readTransport(body?.transport) } : null,
    recentIds: readRecentIds(body?.recentIds), // variety: skipped unless nothing else fits
  });
  return { data: result, status: 200 };
}

/** One turn for the usage notes: what they said and what Spotly showed (place IDs only). */
function describeTurn(body: ChatBody, messages: TurnMessage[], data: ChatReply) {
  const last = messages[messages.length - 1];
  const recorded = last.role === "user" && Boolean(last.audio);
  return {
    turn: messages.filter((m) => m.role === "user").length,
    text: (recorded ? data.heard ?? "" : last.text).slice(0, MAX_MESSAGE_LENGTH),
    voice: recorded || body?.voice === true,
    showAnother: Array.isArray(body?.excludeIds) && body.excludeIds.length > 0,
    reply: data.reply,
    question: data.question?.text ?? null,
    main: data.pick?.main.place.id ?? null,
    alternatives: data.pick?.alternatives.map((a) => a.place.id) ?? [],
    after: data.pick?.after?.place.id ?? null,
    nudge: data.pick?.nudge || null,
    event: data.pick?.main.event ? `${data.pick.main.event.start} ${data.pick.main.event.title}` : null,
  };
}

/**
 * Which model answered, and every try on the way ("gemini-3.5-flash busy 15.0s, gemini-3.8-flash ok 8.2s"),
 * so slow answers can be explained in the friends_activity view.
 */
function describeTries(tries: AiTry[]) {
  // The model whose answer was used: one that passed every check, or else the first that answered at all
  // (askAi keeps that one as a backup)
  const failed = ["busy", "limit", "error", "wrong shape"];
  const answered = tries.find((t) => t.outcome === "ok") ?? tries.find((t) => !failed.includes(t.outcome));
  return {
    model: answered?.model ?? null,
    tries: tries.map((t) => `${t.model} ${t.outcome} ${(t.ms / 1000).toFixed(1)}s`).join(", ") || null,
  };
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

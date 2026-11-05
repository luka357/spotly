import type { OpenStatus } from "./hours.ts";
import type { Place } from "./places.ts";
import { getBudget, priceText } from "./budget.ts";
import { guessLanguage } from "./language.ts";
import type { Preferences } from "./rules.ts";

// ALL AI calls live in this file (CLAUDE.md, rule 3).
// To switch to another provider (e.g. Claude Haiku), only this file changes:
// keep the exported types and `askAi()`, replace `callGemini()`.
//
// We call Gemini's REST API with plain `fetch` (no SDK): it's one HTTP request,
// the same one you can send from the terminal with `curl`.

// ---------- What goes in and what comes out ----------

/** A voice recording from the browser: base64 bytes and their type (e.g. "audio/webm"). */
export type AudioClip = { mimeType: string; data: string };

// `audio`: the user spoke instead of typing (only ever on the latest message). Gemini listens to it directly.
export type AiMessage = { role: "user" | "assistant"; text: string; audio?: AudioClip };

/** One place the AI may choose, with its "open now" status already worked out by our code. */
export type AiCandidate = { place: Place; openStatus: OpenStatus | null; warnings?: string[] };

export type AiInput = {
  messages: AiMessage[]; // the conversation so far, oldest first; the last one is the user's
  candidates: AiCandidate[]; // the ONLY places the AI may pick from
  questionsLeft: number; // 0 → the AI must pick now
  languageText: string; // the user's own latest words, to guess the reply language from ("" for a voice message)
  timeText: string; // e.g. "Sunday 21:40 (evening)"
  weatherText: string | null; // e.g. "14°C, rainy", or null if unknown
};

/** The AI's answer after we checked it. Anything that didn't fit the shape was thrown away. */
export type AiAnswer = {
  heard: string; // a voice message: what the user said, written out ("" if typed, or if it couldn't be understood)
  offTopic: boolean;
  preferences: Omit<Preferences, "excludeIds">;
  followUpQuestion: { text: string; options: string[] } | null;
  // goodToKnow: one honest downside that matters right now (from the place's cons), or "" if none does
  // spot: for big spaces with venues inside (Zeche, Fabrika...), the one venue that fits best, or ""
  mainPick: { placeId: string; why: string; goodToKnow?: string; spot?: string } | null;
  alternatives: { placeId: string; difference: string }[];
  reply: string;
};

// busy: Google is overloaded or we're over the per-minute limit (try again in a minute)
// limit: every model's free requests for today are used up (they come back around noon Tbilisi time)
export type AiResult = { ok: true; answer: AiAnswer } | { ok: false; reason: "busy" | "limit" | "error" };

// ---------- Settings ----------

// Tried in order: if one is overloaded or over its free limit, we try the next.
// Each model has its OWN free daily limit (~20 a day for the flash models), so more models = more answers a day.
// The fast lite model comes third: after two busy flash models, the user shouldn't wait any longer.
// (Checked on our key on 2026-11-05: gemini-3.5-flash shares its limit with 3.6-flash;
//  gemini-2.5-flash and 2.5-flash-lite are no longer available.)
const MODELS = ["gemini-3.5-flash", "gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.7-flash", "gemini-3.1-flash-lite"];
const TIMEOUT_MS = 15_000; // give up on one model after 15 s (a normal answer takes 3–12 s)
const TOTAL_TIME_MS = 45_000; // and on all of them after 45 s (the route may run 60 s on Vercel)
const MIN_TIME_FOR_A_TRY_MS = 5_000; // less time left than this: don't start another model

// A model that just failed is skipped for a while, so the next visitor doesn't wait for it again.
// (Kept in the server's memory: on Vercel each server instance remembers on its own.)
const REST_AFTER_BUSY_MS = 60_000; // overloaded / too slow: try it again in a minute
const REST_AFTER_DAILY_LIMIT_MS = 30 * 60_000; // today's free requests used up: check again in 30 minutes
const restingUntil = new Map<string, number>();

// ---------- The main function ----------

export async function askAi(input: AiInput): Promise<AiResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("GEMINI_API_KEY is missing (.env.local locally, Environment Variables on Vercel)");
    return { ok: false, reason: "error" };
  }

  const candidateIds = new Set(input.candidates.map((c) => c.place.id));
  let sawBusy = false;
  let sawLimit = false;
  let wrongLanguageAnswer: AiAnswer | null = null;

  const startedAt = Date.now();
  // Models that aren't resting first. If all of them are resting, try them all anyway.
  const awake = MODELS.filter((model) => (restingUntil.get(model) ?? 0) <= startedAt);
  for (const model of awake.length > 0 ? awake : MODELS) {
    const timeLeft = TOTAL_TIME_MS - (Date.now() - startedAt);
    if (timeLeft < MIN_TIME_FOR_A_TRY_MS) {
      sawBusy = true;
      break;
    }
    const result = await callGemini(model, apiKey, input, Math.min(TIMEOUT_MS, timeLeft));
    if (result.status === "busy" || result.status === "limit") {
      if (result.status === "busy") sawBusy = true;
      else sawLimit = true;
      restingUntil.set(model, Date.now() + (result.status === "busy" ? REST_AFTER_BUSY_MS : REST_AFTER_DAILY_LIMIT_MS));
      continue; // try the next model
    }
    if (result.status === "error") continue;

    const answer = parseAiAnswer(result.json, candidateIds);
    if (answer) {
      if (!answersInWrongLanguage(answer, input)) return { ok: true, answer };
      // Georgian question, English text: try the next model. If none does better, this answer still beats none.
      console.warn(`[ai] ${model} answered a Georgian message in another language`);
      wrongLanguageAnswer ??= answer;
      continue;
    }
    console.error(`[ai] ${model} returned JSON in the wrong shape, discarded`);
  }

  if (wrongLanguageAnswer) return { ok: true, answer: wrongLanguageAnswer };
  return { ok: false, reason: sawBusy ? "busy" : sawLimit ? "limit" : "error" };
}

const hasGeorgian = (text: string) => /[\u10A0-\u10FF]/.test(text);

/**
 * The user wrote or spoke Georgian, but a text in the answer has no Georgian at all
 * (the models sometimes copy the English facts into "why"). Exported for tests.
 */
export function answersInWrongLanguage(answer: AiAnswer, input: Pick<AiInput, "languageText">): boolean {
  if (!hasGeorgian(input.languageText || answer.heard)) return false;
  const texts = [
    answer.reply,
    answer.mainPick?.why,
    answer.mainPick?.goodToKnow,
    answer.followUpQuestion?.text,
    ...answer.alternatives.map((a) => a.difference),
  ];
  return texts.some((text) => text && !hasGeorgian(text));
}

// ---------- Gemini ----------

type CallResult = { status: "ok"; json: unknown } | { status: "busy" } | { status: "limit" } | { status: "error" };

async function callGemini(model: string, apiKey: string, input: AiInput, timeoutMs: number): Promise<CallResult> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const body = {
    systemInstruction: { parts: [{ text: buildSystemPrompt(input) }] },
    // Gemini calls the assistant "model"
    contents: input.messages.map((m) => ({
      role: m.role === "user" ? "user" : "model",
      parts: m.audio ? [{ inlineData: { mimeType: m.audio.mimeType, data: m.audio.data } }] : [{ text: m.text }],
    })),
    generationConfig: {
      responseMimeType: "application/json",
      responseJsonSchema: ANSWER_SCHEMA, // Gemini must answer in exactly this shape
      maxOutputTokens: 2048,
    },
    // No `safetySettings`: Gemini's default safety filters stay on (CLAUDE.md, rule 4).
  };

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });

    // 429 = over a free limit: today's ("per day" in Google's message) or this minute's
    if (response.status === 429) {
      const perDay = /per ?day/i.test(await response.text());
      console.warn(`[ai] ${model}: HTTP 429 (${perDay ? "daily limit" : "per-minute limit"})`);
      return { status: perDay ? "limit" : "busy" };
    }
    // 5xx = Google is overloaded right now
    if (response.status >= 500) {
      console.warn(`[ai] ${model}: HTTP ${response.status}`);
      return { status: "busy" };
    }
    if (!response.ok) {
      console.error(`[ai] ${model}: HTTP ${response.status}`, await response.text());
      return { status: "error" };
    }

    const data = await response.json();
    // The answer is a JSON string inside the first candidate. If safety filters blocked it, it's missing.
    const text: unknown = data?.candidates?.[0]?.content?.parts?.find((p: { text?: string }) => p.text)?.text;
    if (typeof text !== "string") {
      console.warn(`[ai] ${model}: no text (finishReason: ${data?.candidates?.[0]?.finishReason})`);
      return { status: "error" };
    }
    return { status: "ok", json: JSON.parse(text) };
  } catch (error) {
    // Timeout, no internet, or the text wasn't valid JSON
    console.warn(`[ai] ${model}:`, error instanceof Error ? error.message : error);
    return { status: "busy" };
  }
}

// ---------- The prompt ----------

function buildSystemPrompt(input: AiInput): string {
  const isVoice = Boolean(input.messages[input.messages.length - 1]?.audio);
  const language = isVoice ? "the language the user speaks in the voice message" : guessLanguage(input.languageText);
  const placeList = input.candidates.map(describeCandidate).join("\n");
  const questionRule =
    input.questionsLeft > 0
      ? `You may ask at most ${input.questionsLeft} more follow-up question(s) in this conversation, but only if the answer would really change which place you pick (for example "with friends or on a date?" when the message doesn't say). If the user already said it, or any of the places would fit anyway, don't ask: pick. Never ask about something the list already decides (e.g. don't ask "inside or outside?" if the list has almost only indoor places, like when it rains). Never ask about price.`
      : "You may NOT ask any more questions. Pick now with what you know (followUpQuestion must be null).";

  return `You are Spotly, a friendly local who helps young people in Tbilisi, Georgia decide where to go right now.
You only help with that. If the latest message is not about going somewhere in Tbilisi (homework, code, politics, anything else), set offTopic to true, write one short friendly sentence in "reply" that steers back to finding a place, and set followUpQuestion and mainPick to null.

VOICE: ${
    isVoice
      ? `the latest message is a voice recording. First write in "heard" exactly what the user said, in the language they spoke (Georgian in Georgian letters), then answer it like a typed message. If it's silent, noise or you really can't understand it, set "heard" to "", mainPick and followUpQuestion to null, and in "reply" ask them kindly to say it again.`
      : `the latest message is typed, so "heard" is "".`
  }

LANGUAGE: the user's latest message is in ${language}. Write "userLanguage" first, then reply, why, difference, the question and its options in ${language}. Every one of these texts must be in ${language}, including "why" and "difference", even though the place facts below are in English: translate them. Being in Tbilisi is not a reason to switch to Georgian. Keep place names exactly as written in the list.

RIGHT NOW: ${input.timeText}. Weather: ${input.weatherText ?? "unknown"}.

PLACES: these are the only places you may suggest. They are all open now (and for at least another hour) and fit the weather.
Use only the facts written here; never invent details, prices or places. Use the exact id.
${placeList}

HOW TO ANSWER
- preferences: what the user wants, based on the whole conversation. Use "unknown" / "any" / false when not said. lowBudget is true only if the user says money is tight or asks for something cheap / not expensive. wantsDrinks is true if the user wants to drink something (beer, wine, cocktails, "a drink", "დასალევად").
- DRINKS: if wantsDrinks is true, the main pick and the alternatives must be places where drinking is the point (a bar, pub, beer garden, wine place or a big hangout space with bars), not an activity place like billiards, padel or board games. For "fun with friends and drinks", prefer a lively hangout with several venues or music.
- INSIDE: some places list "inside: ..." (several venues under one roof). For such a main pick, set "spot" to the ONE venue inside that best fits the request, using its exact name from the list, and mention it in "why" (e.g. "head to KAOS Bar, there's live music"). Otherwise spot is "".
- PRICE: don't bring up money unless the user did. If lowBudget is true, say the rough price in "why", using only the price written in the list. If a place says "price unknown", never call it free, cheap or affordable: just don't mention its price. On a date give the total for two and say clearly that it's for two (e.g. "about 40–60 ₾ for two"); otherwise per person.
- ${questionRule}
- A question: one short question in followUpQuestion.text, 2 to 4 short tap-to-answer options (1 to 4 words each). Set mainPick to null and alternatives to [] and write a very short friendly lead-in in "reply" (a few words, e.g. "Nice, a date!"), with no question in it: the question goes only in followUpQuestion.
- A pick: only choose places whose "good for" includes what the user is going out for (friends, date, work...), and indoor/outdoor as asked. mainPick is the one place you'd really recommend, like a friend would. "why": 1 to 2 short sentences, specific to what the user asked and to now (time, weather). Then exactly 2 alternatives (fewer only if the list has no other fitting place), different from the main pick in a useful way; "difference": a few words on how it differs (e.g. "livelier, with food"). "reply": one short sentence introducing the pick. followUpQuestion is null.
- "goodToKnow" (main pick only): usually "". Write one short, honest sentence from that place's cons or warnings ONLY if it would change the user's plan right now, e.g. a steep walk on a date, muddy paths after rain, entry fees, coffee quality for coffee lovers. Complaints about crowds, queues, cleaning, slow or unfriendly service don't count, especially late at night. Never add a downside that isn't written in the list.
- Keep it short and warm. No lists, no emoji.`;
}

/** One line per place: only the fields that help choose, so the prompt stays short. */
function describeCandidate({ place, openStatus, warnings = [] }: AiCandidate): string {
  const firstSentence = place.summary.split(/(?<=\.)\s/)[0];
  const parts = [
    `id: ${place.id}`,
    place.name,
    place.category,
    place.district ?? place.address.split(",")[0],
    `vibe ${place.vibe}`,
    place.setting,
    `good for ${place.occasions.join("/")}`,
    place.view ? "nice view" : null,
    place.goodInEvening ? "good in the evening" : null,
    describePrice(place),
    place.offers?.length ? `serves: ${place.offers.join(", ")}` : null,
    place.spots?.length ? `inside: ${place.spots.map((s) => `${s.name} (${s.kind})`).join("; ")}` : null,
    openStatus?.label, // always known: places with unknown hours never get this far (lib/rules.ts)
    `rating ${place.rating}`,
    firstSentence,
    `pros: ${place.pros.slice(0, 2).join("; ")}`,
    place.cons.length ? `cons: ${place.cons.join("; ")}` : null,
    warnings.length ? `warnings now: ${warnings.join("; ")}` : null,
  ];
  return "- " + parts.filter(Boolean).join(" | ");
}

/** "price ~10–20 ₾ per person (a cocktail)", or "price unknown". */
function describePrice(place: Place): string {
  const budget = getBudget(place);
  if (!budget) return "price unknown";
  return `price ${priceText(budget)}${budget.note ? ` (${budget.note})` : ""}`;
}

// ---------- The answer's shape (JSON Schema) ----------

const ANSWER_SCHEMA = {
  type: "object",
  properties: {
    heard: { type: "string" }, // first: for a voice message, the AI writes down what it heard before anything else
    userLanguage: { type: "string" }, // then the language, before writing anything
    offTopic: { type: "boolean" },
    preferences: {
      type: "object",
      properties: {
        occasion: { type: "string", enum: ["work", "friends", "date", "relax", "fun", "unknown"] },
        vibe: { type: "string", enum: ["calm", "moderate", "lively", "unknown"] },
        setting: { type: "string", enum: ["indoor", "outdoor", "any"] },
        wantsView: { type: "boolean" },
        wantsFood: { type: "boolean" },
        lowBudget: { type: "boolean" },
        wantsDrinks: { type: "boolean" },
      },
      required: ["occasion", "vibe", "setting", "wantsView", "wantsFood", "lowBudget", "wantsDrinks"],
    },
    followUpQuestion: {
      type: ["object", "null"],
      properties: {
        text: { type: "string" },
        options: { type: "array", items: { type: "string" } },
      },
      required: ["text", "options"],
    },
    mainPick: {
      type: ["object", "null"],
      properties: {
        placeId: { type: "string" },
        why: { type: "string" },
        goodToKnow: { type: "string" },
        spot: { type: "string" },
      },
      required: ["placeId", "why", "goodToKnow", "spot"],
    },
    alternatives: {
      type: "array",
      items: {
        type: "object",
        properties: {
          placeId: { type: "string" },
          difference: { type: "string" },
        },
        required: ["placeId", "difference"],
      },
    },
    reply: { type: "string" },
  },
  required: ["heard", "userLanguage", "offTopic", "preferences", "followUpQuestion", "mainPick", "alternatives", "reply"],
};

// ---------- Checking the answer ----------

const OCCASIONS = ["work", "friends", "date", "relax", "fun"] as const;
const VIBES = ["calm", "moderate", "lively"] as const;
const SETTINGS = ["indoor", "outdoor"] as const;

/**
 * Checks the AI's JSON by hand. Returns null if the basic shape is wrong.
 * Place IDs that aren't in our candidate list are dropped: the AI can't sneak in a place.
 * Exported for tests.
 */
export function parseAiAnswer(raw: unknown, candidateIds: Set<string>): AiAnswer | null {
  if (!isObject(raw)) return null;
  if (typeof raw.reply !== "string" || typeof raw.offTopic !== "boolean") return null;

  const prefs = isObject(raw.preferences) ? raw.preferences : {};
  const preferences: AiAnswer["preferences"] = {
    occasion: oneOf(prefs.occasion, OCCASIONS),
    vibe: oneOf(prefs.vibe, VIBES),
    setting: oneOf(prefs.setting, SETTINGS),
    wantsView: prefs.wantsView === true,
    wantsFood: prefs.wantsFood === true,
    lowBudget: prefs.lowBudget === true,
    wantsDrinks: prefs.wantsDrinks === true,
  };

  let followUpQuestion: AiAnswer["followUpQuestion"] = null;
  const q = raw.followUpQuestion;
  if (isObject(q) && typeof q.text === "string" && q.text.trim() && Array.isArray(q.options)) {
    const options = q.options.filter((o): o is string => typeof o === "string" && o.trim() !== "").slice(0, 4);
    followUpQuestion = { text: q.text.trim(), options };
  }

  let mainPick: AiAnswer["mainPick"] = null;
  const m = raw.mainPick;
  if (isObject(m) && typeof m.placeId === "string" && typeof m.why === "string" && candidateIds.has(m.placeId)) {
    const goodToKnow = typeof m.goodToKnow === "string" ? m.goodToKnow.trim().slice(0, 200) : "";
    // spot: only kept if it's a real venue of this place (checked in lib/chat.ts, which knows the places)
    const spot = typeof m.spot === "string" ? m.spot.trim().slice(0, 80) : "";
    mainPick = { placeId: m.placeId, why: m.why.trim(), goodToKnow, spot };
  }

  const alternatives: AiAnswer["alternatives"] = [];
  if (Array.isArray(raw.alternatives)) {
    for (const a of raw.alternatives) {
      if (!isObject(a) || typeof a.placeId !== "string" || typeof a.difference !== "string") continue;
      if (!candidateIds.has(a.placeId)) continue; // not from our list
      if (a.placeId === mainPick?.placeId) continue;
      if (alternatives.some((x) => x.placeId === a.placeId)) continue; // duplicate
      alternatives.push({ placeId: a.placeId, difference: a.difference.trim() });
      if (alternatives.length === 2) break;
    }
  }

  const heard = typeof raw.heard === "string" ? raw.heard.trim().slice(0, 500) : "";
  return { heard, offTopic: raw.offTopic, preferences, followUpQuestion, mainPick, alternatives, reply: raw.reply.trim() };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The value if it's one of the allowed strings, otherwise undefined ("unknown", "any", junk). */
function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  return allowed.includes(value as T) ? (value as T) : undefined;
}

// ---------- Voice: a recording into text ----------

// Tested on real Georgian speech, 2026-11-05: 3.1-flash-lite was the fastest and got every word right on a short
// sentence (1.4 s). The Live API gave no words while speaking, and got more of them wrong.
const TRANSCRIBE_MODELS = ["gemini-3.1-flash-lite", "gemini-3.5-flash-lite", "gemini-3.5-flash"];
const TRANSCRIBE_TIMEOUT_MS = 8_000;
const TRANSCRIBE_PROMPT =
  "Write exactly what the speaker says, word for word, in the language they speak (Georgian in Georgian letters). Only their words, nothing else. If nobody is speaking, write nothing.";

/** What the user said ("" if nothing), or null if no model could do it. */
export async function transcribe(audio: AudioClip): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  for (const model of TRANSCRIBE_MODELS) {
    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: TRANSCRIBE_PROMPT }] },
          contents: [{ role: "user", parts: [{ inlineData: { mimeType: audio.mimeType, data: audio.data } }] }],
        }),
        signal: AbortSignal.timeout(TRANSCRIBE_TIMEOUT_MS),
      });
      if (!response.ok) {
        console.warn(`[ai] ${model} (transcribe): HTTP ${response.status}`);
        continue;
      }
      const data = await response.json();
      const parts: { text?: string }[] = data?.candidates?.[0]?.content?.parts ?? [];
      return parts.map((p) => p.text ?? "").join("").trim().slice(0, 500);
    } catch (error) {
      console.warn(`[ai] ${model} (transcribe):`, error instanceof Error ? error.message : error);
    }
  }
  return null;
}

// ---------- Voice: Spotly reads its answer aloud ----------

// Gemini text-to-speech. It speaks Georgian (the browser's own voices don't, on most computers and phones).
// Checked 2026-11-05: these models use the newer "interactions" endpoint and return a WAV file.
const SPEECH_MODELS = ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts"];
const SPEECH_VOICE = "Kore";
const SPEECH_TIMEOUT_MS = 20_000;

/** Turns text into speech. Returns the WAV bytes, or null if it didn't work (then Spotly just stays quiet). */
export async function speak(text: string): Promise<ArrayBuffer | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  for (const model of SPEECH_MODELS) {
    try {
      const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify({
          model,
          input: [{ type: "user_input", content: [{ type: "text", text }] }],
          response_format: { type: "audio" },
          generation_config: { speech_config: [{ voice: SPEECH_VOICE }] },
        }),
        signal: AbortSignal.timeout(SPEECH_TIMEOUT_MS),
      });
      if (!response.ok) {
        console.warn(`[ai] ${model}: HTTP ${response.status}`);
        continue;
      }
      const data = await response.json();
      // The audio is base64 inside one of the "steps" of the answer
      const steps: { content?: { data?: string }[] }[] = Array.isArray(data?.steps) ? data.steps : [];
      const audio = steps.flatMap((step) => step.content ?? []).find((c) => typeof c.data === "string")?.data;
      if (audio) return new Uint8Array(Buffer.from(audio, "base64")).buffer;
      console.warn(`[ai] ${model}: no audio in the answer`);
    } catch (error) {
      console.warn(`[ai] ${model}:`, error instanceof Error ? error.message : error);
    }
  }
  return null;
}

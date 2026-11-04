import type { AiAnswer, AiInput, AiResult } from "./ai.ts";
import { tbilisiTime, type OpenStatus } from "./hours.ts";
import { isEnglish } from "./language.ts";
import type { Place } from "./places.ts";
import { isEvening, rankPlaces, type Conditions, type RankedPlace } from "./rules.ts";
import type { Weather } from "./weather-parse.ts";

// One turn of the conversation, from the user's message to Spotly's answer:
//   1. our rules pick the possible places (open now, fit the weather, not shown yet)
//   2. the AI reads the conversation and either asks one question or picks from that list
//   3. our rules check the pick; if it doesn't fit, we swap in the best place ourselves
// The AI call is passed in (`ask`), so tests can use a fake AI instead of the real one.

export const MAX_QUESTIONS = 2; // CLAUDE.md: usually 0–1, hard limit 2

// What the "Show another" button sends. It's always English, so we don't guess the language from it.
export const SHOW_ANOTHER_MESSAGE = "Show me another place";
const MAX_CANDIDATES = 60; // how many places the AI sees at most (all 58 fit; one line each keeps the prompt small)

/** A message as the browser keeps it. Spotly's messages may carry a follow-up question. */
export type TurnMessage =
  | { role: "user"; text: string }
  | { role: "assistant"; text: string; question?: string };

export type ShownPlace = { place: Place; openStatus: OpenStatus | null };
// goodToKnow "" = nothing to warn about now. spot: the venue inside a big space (Zeche, Fabrika...) that fits best.
export type MainPick = ShownPlace & { why: string; goodToKnow: string; spot: string | null };
export type Alternative = ShownPlace & { difference: string };

/** What /api/chat sends back to the browser. */
export type Pick = {
  main: MainPick;
  alternatives: Alternative[];
  noMoreLeft: boolean; // true: these are the last places that fit right now ("Show another" turns off)
  forTwo: boolean; // a date: the card shows the price for two
};

export type ChatReply = {
  reply: string;
  question?: { text: string; options: string[] };
  pick?: Pick;
};

export type TurnInput = {
  messages: TurnMessage[];
  excludeIds: string[]; // places already shown ("Show another")
  places: Place[];
  now: Date;
  weather: Weather | null;
  ask: (input: AiInput) => Promise<AiResult>;
};

export async function runTurn(input: TurnInput): Promise<ChatReply> {
  const conditions: Conditions = { now: input.now, weather: input.weather?.now };

  // 1. Possible places: only the hard rules (open, weather, not shown). No preferences yet:
  //    the AI works those out from the conversation.
  const possible = rankPlaces(input.places, { excludeIds: input.excludeIds }, conditions).slice(0, MAX_CANDIDATES);
  if (possible.length === 0) {
    return { reply: "I've run out of places that are open and fit right now. Try a new search a bit later!" };
  }

  // 2. Ask the AI
  const questionsAsked = input.messages.filter((m) => m.role === "assistant" && m.question).length;
  const questionsLeft = Math.max(0, MAX_QUESTIONS - questionsAsked);

  // The user's own latest words (not the button text): a Georgian chat stays Georgian after "Show another"
  const languageText =
    input.messages.findLast((m) => m.role === "user" && m.text !== SHOW_ANOTHER_MESSAGE)?.text ?? "";

  const result = await input.ask({
    messages: input.messages.map((m) => ({
      role: m.role,
      text: m.role === "assistant" && m.question ? `${m.text} ${m.question}` : m.text,
    })),
    candidates: possible.map((r) => ({ place: r.place, openStatus: r.openStatus, warnings: r.warnings })),
    questionsLeft,
    languageText,
    timeText: describeTime(input.now),
    weatherText: input.weather ? `${input.weather.temperature}°C, ${input.weather.label.toLowerCase()}` : null,
  });

  if (!result.ok) {
    return {
      reply:
        result.reason === "busy"
          ? "I'm a bit overloaded right now. Give me a minute and try again."
          : "Something went wrong on my side. Please try again.",
    };
  }
  const answer = result.answer;

  if (answer.offTopic) return { reply: answer.reply || "I can only help you find a place in Tbilisi. Where to?" };

  if (answer.followUpQuestion && questionsLeft > 0 && answer.followUpQuestion.options.length >= 2) {
    return { reply: answer.reply, question: answer.followUpQuestion };
  }

  // 3. A pick, checked by our rules
  const pick = checkPick(answer, possible, input.excludeIds, conditions, languageText);
  if (!pick) return { reply: noMorePlacesText(languageText) };
  return { reply: answer.reply, pick };
}

/**
 * Makes sure the main pick and alternatives really fit what the user wants, using our rules.
 * The AI is good at reading people; our rules are sure about facts (occasion, indoor/outdoor).
 * Exported for tests.
 */
export function checkPick(
  answer: AiAnswer,
  possible: RankedPlace[],
  excludeIds: string[],
  conditions: Conditions,
  languageText = "",
): Pick | null {
  const places = possible.map((r) => r.place);
  // Places that fit the preferences the AI understood.
  let fitting = rankPlaces(places, { ...answer.preferences, excludeIds }, conditions);
  if (fitting.length === 0) {
    // Nothing fits. If the user has already seen places ("Show another"), we've run out: say so
    // instead of showing something unrelated (like a bar when they asked for a place to work).
    if (excludeIds.length > 0) return null;
    // First answer and nothing fits (e.g. everything for work is closed at night): best of what's open.
    fitting = possible;
  }

  const byId = new Map(fitting.map((r) => [r.place.id, r]));

  // The main pick, in order of preference:
  //   the AI's main pick → the AI's first alternative that fits → our best fit.
  // The AI's texts are in the user's language, so we use them whenever we can.
  const aiOptions = [
    ...(answer.mainPick ? [{ placeId: answer.mainPick.placeId, text: answer.mainPick.why }] : []),
    ...answer.alternatives.map((a) => ({ placeId: a.placeId, text: a.difference })),
  ];
  const aiMain = aiOptions.find((option) => byId.has(option.placeId));
  const mainRanked = aiMain ? byId.get(aiMain.placeId)! : fitting[0];
  const isAiOwnMain = Boolean(aiMain && aiMain.placeId === answer.mainPick?.placeId);
  const main: MainPick = {
    place: mainRanked.place,
    openStatus: mainRanked.openStatus,
    why: aiMain ? aiMain.text : fallbackWhy(mainRanked),
    // The AI's note only belongs to its own main pick; for a swapped-in place we show none.
    goodToKnow: isAiOwnMain ? (answer.mainPick?.goodToKnow ?? "") : "",
    // The AI's spot only counts if it's really one of this place's venues (exact name, any letter case).
    spot: isAiOwnMain ? findSpot(mainRanked.place, answer.mainPick?.spot) : null,
  };

  const alternatives: Alternative[] = [];
  for (const alt of answer.alternatives) {
    const ranked = byId.get(alt.placeId);
    if (ranked && ranked.place.id !== main.place.id) {
      alternatives.push({ place: ranked.place, openStatus: ranked.openStatus, difference: alt.difference });
    }
  }
  // Fewer than 2 good alternatives from the AI → fill up with our next best places.
  // We have no AI text for those: in English chats we show the category, otherwise no text
  // (better no line than an English line in a Georgian chat).
  for (const ranked of fitting) {
    if (alternatives.length >= 2) break;
    if (ranked.place.id === main.place.id || alternatives.some((a) => a.place.id === ranked.place.id)) continue;
    alternatives.push({ place: ranked.place, openStatus: ranked.openStatus, difference: isEnglish(languageText) ? ranked.place.category : "" });
  }

  // Nothing else fits beyond what we're showing now → the next "Show another" would have nothing to show
  const noMoreLeft = fitting.length <= 1 + alternatives.length;

  return { main, alternatives, noMoreLeft, forTwo: answer.preferences.occasion === "date" };
}

/** The venue's name as written in our data, or null if the place has no venue by that name. */
function findSpot(place: Place, name: string | undefined): string | null {
  if (!name) return null;
  return place.spots?.find((s) => s.name.toLowerCase() === name.trim().toLowerCase())?.name ?? null;
}

/** When everything that fits has been shown. Georgian chats get a Georgian message. */
function noMorePlacesText(languageText: string): string {
  if (/[\u10A0-\u10FF]/.test(languageText)) {
    return "ამ წუთას ესაა ყველაფერი, რაც შენს მოთხოვნას ერგება და ღიაა. მითხარი, სხვა რა გამოგადგებოდა?";
  }
  return "That's everything that fits and is open right now. Tell me what else could work for you?";
}

/** Used only if none of the AI's places fit: the place's own first sentence (in English). */
function fallbackWhy(ranked: RankedPlace): string {
  return ranked.place.summary.split(/(?<=\.)\s/)[0];
}

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "Sunday 21:40 (evening)" in Tbilisi time, for the AI. */
export function describeTime(now: Date): string {
  const { dayIndex, minutes } = tbilisiTime(now);
  const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
  const mm = String(minutes % 60).padStart(2, "0");
  return `${DAY_NAMES[dayIndex]} ${hh}:${mm}${isEvening(now) ? " (evening)" : ""}`;
}

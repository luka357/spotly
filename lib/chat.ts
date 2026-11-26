import type { AiAnswer, AiInput, AiResult, AudioClip } from "./ai.ts";
import { getOpenStatus, minutesUntilClose, tbilisiTime, type OpenStatus } from "./hours.ts";
import { walkMinutes } from "./areas.ts";
import { describeEvent, eventToday, type PlaceEvent } from "./events.ts";
import { afterLine, fartherLine, isEnglish, pickLine, replyNamesOtherPlace, spotlyText, spotlyTextIn, type TextKey } from "./language.ts";
import type { Place } from "./places.ts";
import { widenedKm, withinReach, type Reach } from "./reach.ts";
import { saidActivity } from "./said-activity.ts";
import {
  bestForOccasion,
  fitsActivity,
  isEvening,
  rankPlaces,
  servesFood,
  type AfterActivity,
  type Conditions,
  type Preferences,
  type RankedPlace,
} from "./rules.ts";
import type { Weather } from "./weather-parse.ts";

// One turn of the conversation, from the user's message to Spotly's answer:
//   1. our rules pick the possible places (open now, fit the weather, not shown yet)
//   2. the AI reads the conversation and either asks one question or picks from that list
//   3. our rules check the pick; if it doesn't fit, we swap in the best place ourselves
// The AI call is passed in (`ask`), so tests can use a fake AI instead of the real one.

export const MAX_QUESTIONS = 1; // CLAUDE.md: Spotly prefers to pick and nudge for more; at most one question

// What the "Show another" button sends. It's always English, so we don't guess the language from it.
export const SHOW_ANOTHER_MESSAGE = "Show me another place";
const MAX_CANDIDATES = 60; // how many places the AI sees at most (all 58 fit; one line each keeps the prompt small)

/** A message as the browser keeps it. Spotly's messages may carry a follow-up question. */
// A user message is typed (`text`) or spoken (`audio`, then `text` is "": the AI writes down what it heard).
export type TurnMessage =
  | { role: "user"; text: string; audio?: AudioClip }
  | { role: "assistant"; text: string; question?: string };

// event: what's on there today (data/events.json), shown on the card with a link to where it came from
export type ShownPlace = { place: Place; openStatus: OpenStatus | null; event?: PlaceEvent | null };
// goodToKnow "" = nothing to warn about now. spot: the venue inside a big space (Zeche, Fabrika...) that fits best.
// whyIsShort: the AI's own main pick didn't fit our rules, so `why` is the short "how it differs" line of the
// AI alternative that took its place (the card then says "In short", not "Why this place")
export type MainPick = ShownPlace & { why: string; goodToKnow: string; spot: string | null; whyIsShort?: boolean };
export type Alternative = ShownPlace & { difference: string };
// "Coffee, then a walk": the nearest place for the second part, a short walk from the main pick
export type AfterPlace = ShownPlace & { minutes: number; line: string };

/** What /api/chat sends back to the browser. */
export type Pick = {
  main: MainPick;
  alternatives: Alternative[];
  after: AfterPlace | null; // only when the user said what they want to do afterwards, and something is close
  noMoreLeft: boolean; // true: these are the last places that fit right now ("Show another" turns off)
  forTwo: boolean; // a date: the card shows the price for two
  nudge: string; // a short line that gets the user to say more ("" if nothing's missing)
  farther: string; // nothing was within the distance limit: our own line with the distance ("" otherwise)
};

const MAX_WALK_AFTER_MINUTES = 20; // farther than this isn't "nearby": then we show nothing

export type ChatReply = {
  reply: string;
  listening?: boolean; // not a request yet ("wait", "hmm"): no place; in a voice chat the mic opens again
  heard?: string; // a voice message: what Spotly understood, shown as the user's message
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
  lastPickId?: string; // the place on screen when this message was sent
  shownIds?: string[]; // every place shown so far: left out when the user wants something different
  // The language picked for the microphone: for a recording, our own texts (errors...) can't read it from text
  voiceLanguage?: "ka" | "en";
  events?: PlaceEvent[]; // tests pass their own; otherwise data/events.json
  // Where the user is and how they'll go (step 6 adds it). Missing → no distance filter, same as before.
  reach?: Reach | null;
  // Variety (step 8): the last main places this browser was shown (lib/recent-picks.ts). Skipped unless nothing
  // else fits. Missing → nothing skipped, same as before.
  recentIds?: string[];
};

export async function runTurn(input: TurnInput): Promise<ChatReply> {
  const conditions: Conditions = { now: input.now, weather: input.weather?.now, dark: input.weather ? !input.weather.isDay : undefined, events: input.events };
  const eventOf = (place: Place) => eventToday(place.id, input.now, input.events);
  // The user's own latest words (not the button text): a Georgian chat stays Georgian after "Show another"
  // (For a voice message it's "": the AI hears the language itself.)
  const last = input.messages[input.messages.length - 1];
  const isVoice = last?.role === "user" && Boolean(last.audio);
  const languageText = isVoice
    ? ""
    : (input.messages.findLast((m) => m.role === "user" && m.text !== SHOW_ANOTHER_MESSAGE)?.text ?? "");

  // 1. Possible places: only the hard rules (open, weather, not shown). No preferences yet:
  //    the AI works those out from the conversation.
  // Our own texts (errors, limits...) in the user's language. A recording has no text yet: use the mic's language.
  const say = (key: TextKey, text = languageText) =>
    isVoice && !text ? spotlyTextIn(key, input.voiceLanguage ?? "en") : spotlyText(key, text);

  // "Wait", "hmm", just "hi": not a request yet. No place, and no AI call needed (saves the small free limit).
  const notYet = isVoice ? null : notARequestYet(languageText);
  if (notYet) return { reply: say(notYet === "greeting" ? "greeting" : "listening"), listening: true };

  // Every place that passes the must-haves we know before the AI (open, weather, not shown); then "not too far"
  const allPossible = rankPlaces(input.places, { excludeIds: input.excludeIds }, conditions);
  const possible = withinReach(allPossible, input.reach).slice(0, MAX_CANDIDATES);
  if (possible.length === 0) {
    return { reply: say("nothingOpen") };
  }

  // Variety: the AI doesn't see the last places this browser was shown (if anything else is left to choose from)
  const recent = recentToSkip(input.recentIds, input.lastPickId, languageText, input.places);
  const fresh = possible.filter((r) => !recent.includes(r.place.id));
  const candidates = fresh.length > 0 ? fresh : possible;

  // 2. Ask the AI
  const lastPick = input.places.find((place) => place.id === input.lastPickId);
  const questionsAsked = input.messages.filter((m) => m.role === "assistant" && m.question).length;
  const questionsLeft = Math.max(0, MAX_QUESTIONS - questionsAsked);


  const result = await input.ask({
    messages: input.messages.map((m) => ({
      role: m.role,
      text: m.role === "assistant" && m.question ? `${m.text} ${m.question}` : m.text,
      audio: m.role === "user" ? m.audio : undefined,
    })),
    candidates: candidates.map((r) => ({
      place: r.place,
      openStatus: r.openStatus,
      warnings: r.warnings,
      closesInMinutes: closesSoon(r.place, input.now),
      // So the AI can choose a cafe with a park close by for "coffee, then a walk"
      walkNearby: fitsActivity(r.place, "walk") ? undefined : findAfterPlace(r.place, "walk", possible, undefined, "")?.minutes,
      event: describeEventOf(eventOf(r.place)),
    })),
    closedNow: closedPlaces(input.places, input.now),
    lastPick: lastPick ?? null,
    questionsLeft,
    languageText,
    timeText: describeTime(input.now),
    // Wind isn't in the label, but it takes outdoor places away: the AI must know, to say why (e.g. no rooftop view tonight)
    weatherText: input.weather
      ? `${input.weather.temperature}°C, ${input.weather.label.toLowerCase()}${input.weather.now.isWindy ? ", strong wind: terraces, rooftops and other outdoor places are left out" : ""}`
      : null,
  });

  if (!result.ok) {
    const key = { busy: "busy", limit: "dailyLimit", error: "error" } as const;
    return { reply: say(key[result.reason]) };
  }
  const answer = result.answer;
  // A voice message: send back what Spotly heard, so the browser can show it as the user's message
  const withHeard = (reply: ChatReply): ChatReply => (isVoice ? { ...reply, heard: answer.heard } : reply);
  const userText = isVoice ? answer.heard : languageText; // for our own texts below

  // A voice message nobody could understand: ask again, don't guess a place
  if (isVoice && !answer.heard) return withHeard({ reply: answer.reply || say("didntHear") });

  if (answer.offTopic) return withHeard({ reply: answer.reply || say("offTopic", userText) });

  // Not a request yet (the AI noticed, or a recording turned out to be just "wait"): no place, keep listening
  // For a recording that turned out to be just "hello hello" or "wait", our own line (always greets back)
  const heardNotYet = isVoice ? notARequestYet(answer.heard) : null;
  if (heardNotYet) return withHeard({ reply: say(heardNotYet === "greeting" ? "greeting" : "listening", userText), listening: true });
  if (answer.listening) return withHeard({ reply: answer.reply || say("listening", userText), listening: true });

  if (answer.followUpQuestion && questionsLeft > 0 && answer.followUpQuestion.options.length >= 2) {
    // The lead-in must not ask anything itself: on screen and read aloud, the question would come twice
    const leadIn = answer.reply.includes("?") ? say("leadIn", userText) : answer.reply;
    return withHeard({ reply: leadIn, question: answer.followUpQuestion });
  }

  // An activity the user never said (the Luza case: "games" on a "cheap date idea") doesn't beat the occasion:
  // keep it only when their own words in this conversation name it (lib/said-activity.ts)
  const activity = answer.preferences.activity;
  const everythingSaid = [...input.messages.filter((m) => m.role === "user").map((m) => m.text), answer.heard].join(" \n ");
  if (activity && !saidActivity(everythingSaid, activity)) answer.preferences = { ...answer.preferences, activity: undefined };

  // 3. A pick, checked by our rules
  const pick = checkPick(answer, possible, input.excludeIds, conditions, userText, { lastPick, shownIds: input.shownIds, reach: input.reach, allPossible, recent });
  if (!pick) return withHeard({ reply: say("nothingLeft", userText) });
  // One nudge (or question) per conversation is enough: asking again sounds like a form, not a friend
  const alreadyAsked = input.messages.some((m) => m.role === "assistant" && (m.question || m.text.includes("?")));
  if (alreadyAsked) pick.nudge = "";
  // The reply must sit above the right card: if it names another place (the AI mixed them up, or our rules
  // swapped the AI's pick), a plain line with the main pick's name instead
  const wrongName = replyNamesOtherPlace(answer.reply, pick.main.place.name, possible.map((r) => r.place.name));
  const reply = wrongName ? pickLine(pick.main.place.name, userText) : answer.reply;
  // What's on today at the places on screen: the card shows it, with the link to where it came from
  pick.main.event = eventOf(pick.main.place);
  for (const alternative of pick.alternatives) alternative.event = eventOf(alternative.place);
  // Nothing was within the distance limit, so we went a bit farther: say so, with the distance (our own line)
  const km = widenedKm(pick.main.place, input.reach);
  pick.farther = km === null ? "" : fartherLine(km, userText, input.reach?.transport ?? null);
  return withHeard({ reply: freshLine(reply, input.messages, userText), pick });
}

/**
 * The recent places to skip this turn (variety). Not skipped: the place on screen now (they may be asking about
 * it), and a place the user names in their message ("back to Fabrika").
 */
function recentToSkip(recentIds: string[] = [], lastPickId: string | undefined, userText: string, places: Place[]): string[] {
  const text = userText.toLowerCase();
  const named = (id: string) => {
    const name = places.find((place) => place.id === id)?.name.split("|")[0].trim().toLowerCase() ?? "";
    return name.length >= 3 && text.includes(name);
  };
  return recentIds.filter((id) => id !== lastPickId && !named(id));
}

function describeEventOf(event: PlaceEvent | null): string | undefined {
  return event ? describeEvent(event) : undefined;
}

// Words that only say hi, or only fill a pause. A message made ONLY of these isn't a request yet,
// so "wait, I want coffee" or "hi, somewhere for a date" are real requests.
const GREETING_WORDS = new Set([
  "გამარჯობა", "სალამი", "ჰეი", "ჰაი", "ჰელო", "მოგესალმები", "სპოტლი", "სფოთლი",
  "hello", "hi", "hey", "hiya", "yo", "there", "spotly",
]);
const FILLER_WORDS = new Set([
  "მოიცა", "მოიცადე", "რა", "ერთი", "წუთი", "წამი", "წუთით", "წამით", "აბა", "ანუ", "ალო",
  "wait", "hold", "on", "one", "sec", "second", "just", "a",
]);
// Sounds: "hmm", "umm", "uh", "ჰმმ", "ეეე", "ააა", "მმმ"
const SOUND = /^(h+m+|u+m+|u+h+|e+r+m*|ჰ+მ+|ე+|ა+|მ+)$/;

/**
 * "greeting" = only says hi ("hello hello გამარჯობა"), "filler" = only fills a pause ("მოიცა", "hmm"),
 * null = a real request. Exported for tests.
 */
export function notARequestYet(text: string): "greeting" | "filler" | null {
  const words = text.toLowerCase().replace(/[.,!?…:;"'«»„“”-]/g, " ").split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  if (!words.every((w) => GREETING_WORDS.has(w) || FILLER_WORDS.has(w) || SOUND.test(w))) return null;
  return words.some((w) => GREETING_WORDS.has(w)) ? "greeting" : "filler";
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
  { lastPick, shownIds = [], reach, allPossible, recent = [] }: { lastPick?: Place; shownIds?: string[]; reach?: Reach | null; allPossible?: RankedPlace[]; recent?: string[] } = {},
): Pick | null {
  // With a location: every place that passed the early must-haves, so "not too far" can widen after the AI's
  // wishes (budget...) are known. Without one: the AI's candidates, as before.
  const places = (reach && allPossible ? allPossible : possible).map((r) => r.place);
  // Our must-haves with these wishes, then "not too far" (widens only if nothing nearer passes them all)
  const rank = (prefs: Preferences) => withinReach(rankPlaces(places, prefs, conditions), reach);
  // "Something different": nothing they've already seen
  const skip = answer.refine === "different" ? [...new Set([...excludeIds, ...shownIds])] : excludeIds;
  // Places that fit the preferences the AI understood.
  let fitting = rank({ ...answer.preferences, excludeIds: skip });
  // Nothing open in that part of the city: the same wishes anywhere else (the AI says so in its text)
  if (fitting.length === 0 && answer.preferences.area && excludeIds.length === 0) {
    fitting = rank({ ...answer.preferences, area: undefined, excludeIds: skip });
  }
  // What they want to do can't be done now (a walk in the rain): the rest of their wishes, without it
  if (fitting.length === 0 && answer.preferences.activity) {
    fitting = rank({ ...answer.preferences, activity: undefined, excludeIds: skip });
  }
  // Only the places that fit the occasion best (a calm cafe before a park on a date)
  fitting = bestForOccasion(fitting, answer.preferences.occasion);
  // "Coffee, then a walk": only places with something for afterwards close by (if any have it)
  if (answer.after) {
    const after = answer.after;
    const withAfter = fitting.filter((r) => findAfterPlace(r.place, after, possible, answer.preferences.occasion, "") !== null);
    if (withAfter.length > 0) fitting = withAfter;
  }
  // "Food too": the same feel, so nothing with the opposite vibe of what's on screen (if anything else fits)
  if (answer.refine === "add" && lastPick) {
    const sameFeel = fitting.filter((r) => !areOppositeVibes(r.place.vibe, lastPick.vibe));
    if (sameFeel.length > 0) fitting = sameFeel;
  }
  if (fitting.length === 0) {
    // Nothing fits. If the user has already seen places ("Show another"), we've run out: say so
    // instead of showing something unrelated (like a bar when they asked for a place to work).
    if (excludeIds.length > 0) return null;
    // First answer and nothing fits (e.g. everything for work is closed at night): best of what's open.
    fitting = possible;
  }
  // Counted before the variety step below: places shown recently still count as "left" for "Show another"
  const fittingCount = fitting.length;
  // Variety: the last places this browser was shown, only if nothing else fits
  const notRecent = fitting.filter((r) => !recent.includes(r.place.id));
  if (notRecent.length > 0) fitting = notRecent;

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
    why: aiMain ? aiMain.text : fallbackWhy(mainRanked, languageText),
    whyIsShort: Boolean(aiMain) && !isAiOwnMain,
    // The AI's note only belongs to its own main pick; for a swapped-in place we show none.
    goodToKnow: isAiOwnMain ? (answer.mainPick?.goodToKnow ?? "") : "",
    // The AI's spot only counts if it's really one of this place's venues (exact name, any letter case).
    spot: isAiOwnMain ? findSpot(mainRanked.place, answer.mainPick?.spot) : null,
  };

  const alternatives: Alternative[] = [];
  for (const alt of answer.alternatives) {
    const ranked = byId.get(alt.placeId);
    if (ranked && ranked.place.id !== main.place.id) {
      // The AI sometimes leaves the line empty: then a few words from the place's own facts
      const difference = alt.difference || shortFacts(ranked.place, languageText);
      alternatives.push({ place: ranked.place, openStatus: ranked.openStatus, difference });
    }
  }
  // Fewer than 2 good alternatives from the AI → fill up with our next best places,
  // with a few words from their own facts in the user's language ("calm cafe, with a view").
  for (const ranked of fitting) {
    if (alternatives.length >= 2) break;
    if (ranked.place.id === main.place.id || alternatives.some((a) => a.place.id === ranked.place.id)) continue;
    alternatives.push({ place: ranked.place, openStatus: ranked.openStatus, difference: shortFacts(ranked.place, languageText) });
  }

  // Nothing else fits beyond what we're showing now → the next "Show another" would have nothing to show
  const noMoreLeft = fittingCount <= 1 + alternatives.length;

  const after = answer.after ? findAfterPlace(main.place, answer.after, possible, answer.preferences.occasion, languageText) : null;

  return { main, alternatives, after, noMoreLeft, forTwo: answer.preferences.occasion === "date", nudge: keepNudge(answer, excludeIds), farther: "" };
}

/**
 * "Coffee, then a walk": the place for the second part nearest to the main pick, if it's a short walk away.
 * From `possible`, so it's open now and fits the weather. Exported for tests.
 */
export function findAfterPlace(
  main: Place,
  activity: AfterActivity,
  possible: RankedPlace[],
  occasion: Preferences["occasion"],
  languageText: string,
): AfterPlace | null {
  let options = possible.filter((r) => r.place.id !== main.id && fitsActivity(r.place, activity));
  // A walk on a date: rather the nice park than the sports ground (if one is close too)
  options = bestForOccasion(options, occasion);
  let nearest: { ranked: RankedPlace; minutes: number } | null = null;
  for (const ranked of options) {
    const minutes = walkMinutes(main, ranked.place);
    if (minutes <= MAX_WALK_AFTER_MINUTES && (!nearest || minutes < nearest.minutes)) nearest = { ranked, minutes };
  }
  if (!nearest) return null;
  const { place, openStatus } = nearest.ranked;
  return { place, openStatus, minutes: nearest.minutes, line: afterLine(place.name, nearest.minutes, languageText) };
}

/**
 * The AI likes to add a nudge to everything, so our rules decide: only while we don't know who they're with or
 * what for ("fun" and "relax" are only a mood), and not after "Show another", when they've already seen what we have.
 */
function keepNudge(answer: AiAnswer, excludeIds: string[]): string {
  const occasion = answer.preferences.occasion;
  const known = occasion === "date" || occasion === "friends" || occasion === "work";
  return known || excludeIds.length > 0 ? "" : (answer.nudge ?? "");
}

/** The AI sometimes repeats its opening line word for word. Then use another one, so it never sounds like a machine. */
function freshLine(reply: string, messages: TurnMessage[], userText: string): string {
  const said = messages.filter((m) => m.role === "assistant").map((m) => m.text.trim());
  const options = [reply, spotlyText("howAboutThis", userText), spotlyText("orThisOne", userText)];
  return options.find((line) => !said.includes(line)) ?? reply;
}

function areOppositeVibes(a: Place["vibe"], b: Place["vibe"]): boolean {
  return (a === "calm" && b === "lively") || (a === "lively" && b === "calm");
}

const CLOSES_SOON_MINUTES = 120;

/** Minutes until it closes, if that's soon enough to tell the user (otherwise undefined). */
function closesSoon(place: Place, now: Date): number | undefined {
  const left = minutesUntilClose(place.hours, now);
  return left !== null && left <= CLOSES_SOON_MINUTES ? left : undefined;
}

/** Places that are closed or have unknown hours: the AI never suggests them, but can answer honestly if asked. */
function closedPlaces(places: Place[], now: Date): { name: string; status: string }[] {
  const closed: { name: string; status: string }[] = [];
  for (const place of places) {
    const status = getOpenStatus(place.hours, now);
    if (!status) closed.push({ name: place.name, status: "hours unknown" });
    else if (!status.isOpen) closed.push({ name: place.name, status: status.label });
  }
  return closed;
}

/** The venue's name as written in our data, or null if the place has no venue by that name. */
function findSpot(place: Place, name: string | undefined): string | null {
  if (!name) return null;
  return place.spots?.find((s) => s.name.toLowerCase() === name.trim().toLowerCase())?.name ?? null;
}

// Words for a place's kind and vibe, for shortFacts()
const KIND_WORDS: Record<Place["kind"], { en: string; ka: string }> = {
  cafe: { en: "cafe", ka: "კაფე" },
  restaurant: { en: "restaurant", ka: "რესტორანი" },
  bar: { en: "bar", ka: "ბარი" },
  hangout: { en: "space with several bars", ka: "სივრცე რამდენიმე ბარით" },
  park: { en: "park", ka: "პარკი" },
  viewpoint: { en: "viewpoint", ka: "ხედის წერტილი" },
  games: { en: "games place", ka: "სათამაშო ადგილი" },
  sport: { en: "sports place", ka: "სპორტული ადგილი" },
  amusement: { en: "amusement park", ka: "გასართობი პარკი" },
};
const VIBE_WORDS = { calm: { en: "calm", ka: "მშვიდი" }, lively: { en: "lively", ka: "ცოცხალი" } } as const;

/**
 * A few words about a place from its own facts, in the user's language: "calm cafe, with a view",
 * "ცოცხალი ბარი, საჭმლითაც". For alternatives without an AI line. Exported for tests.
 */
export function shortFacts(place: Place, userText: string): string {
  const lang = /[\u10A0-\u10FF]/.test(userText) ? "ka" : "en";
  const vibe = place.vibe === "moderate" ? null : VIBE_WORDS[place.vibe][lang];
  const parts = [[vibe, KIND_WORDS[place.kind][lang]].filter(Boolean).join(" ")];
  if (place.view) parts.push(lang === "ka" ? "ხედით" : "with a view");
  if (servesFood(place) && place.kind !== "restaurant") parts.push(lang === "ka" ? "საჭმლითაც" : "with food");
  const text = parts.join(", ");
  // Capital letter only in English: toUpperCase() turns Georgian "კ" into Mtavruli "Კ", which looks wrong
  return lang === "en" ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

/**
 * Used only if none of the AI's places fit: the place's own first sentence, which is in English.
 * In other chats, no text is better than an English line.
 */
function fallbackWhy(ranked: RankedPlace, languageText: string): string {
  return isEnglish(languageText) ? ranked.place.summary.split(/(?<=\.)\s/)[0] : "";
}

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "Sunday 21:40 (evening)" in Tbilisi time, for the AI. */
export function describeTime(now: Date): string {
  const { dayIndex, minutes } = tbilisiTime(now);
  const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
  const mm = String(minutes % 60).padStart(2, "0");
  return `${DAY_NAMES[dayIndex]} ${hh}:${mm}${isEvening(now) ? " (evening)" : ""}`;
}

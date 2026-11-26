// Tests for one conversation turn (lib/chat.ts) with a FAKE AI, so no internet and no quota.
// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import type { AiAnswer, AiInput, AiResult } from "./ai.ts";
import { findAfterPlace, notARequestYet, runTurn, shortFacts, SHOW_ANOTHER_MESSAGE, type TurnMessage } from "./chat.ts";
import { rankPlaces } from "./rules.ts";
import { makePlace } from "./test-places.ts";
import { distanceKm } from "./distance.ts";
import { places as realPlaces } from "./places.ts";

const places = [
  makePlace("work-cafe", { occasions: ["work"], vibe: "calm" }),
  makePlace("date-rooftop", { occasions: ["date"], view: true }),
  makePlace("date-wine-bar", { occasions: ["date", "friends"] }),
  makePlace("date-garden", { occasions: ["date", "relax"], setting: "both" }),
  makePlace("friends-billiards", { occasions: ["friends", "fun"], vibe: "lively" }),
];
const now = new Date("2026-11-06T15:00+04:00");
const hello: TurnMessage[] = [{ role: "user", text: "Somewhere for a date" }];

const baseAnswer: AiAnswer = {
  heard: "",
  offTopic: false,
  preferences: { occasion: "date" },
  followUpQuestion: null,
  mainPick: { placeId: "date-rooftop", why: "Great view." },
  alternatives: [{ placeId: "date-wine-bar", difference: "cozier" }],
  reply: "Try this.",
};

/** A fake AI that always gives this answer, and remembers what it was asked. */
function fakeAi(answer: Partial<AiAnswer>) {
  const calls: AiInput[] = [];
  const ask = async (input: AiInput): Promise<AiResult> => {
    calls.push(input);
    return { ok: true, answer: { ...baseAnswer, ...answer } };
  };
  return { ask, calls };
}

const turn = (messages: TurnMessage[], ask: (i: AiInput) => Promise<AiResult>, excludeIds: string[] = []) =>
  runTurn({ messages, excludeIds, places, now, weather: null, ask });

test("a good pick is kept, alternatives filled up to 2", async () => {
  const result = await turn(hello, fakeAi({}).ask);
  assert.equal(result.pick?.main.place.id, "date-rooftop");
  assert.equal(result.pick?.main.why, "Great view.");
  assert.equal(result.pick?.alternatives.length, 2);
});

test("a pick that breaks our rules (work café for a date): the AI's fitting alternative takes its place", async () => {
  const result = await turn(hello, fakeAi({ mainPick: { placeId: "work-cafe", why: "..." } }).ask);
  assert.equal(result.pick?.main.place.id, "date-wine-bar");
  assert.equal(result.pick?.main.why, "cozier"); // the AI's text, in the user's language
  assert.equal(result.pick?.main.whyIsShort, true); // the card says "In short", not "Why this place"
});

test("nothing the AI chose fits: our best fit is used", async () => {
  const result = await turn(hello, fakeAi({ mainPick: { placeId: "work-cafe", why: "..." }, alternatives: [] }).ask);
  assert.notEqual(result.pick?.main.place.id, "work-cafe");
  assert.ok(result.pick?.main.place.occasions.includes("date"));
});

test("already shown places are not sent to the AI", async () => {
  const ai = fakeAi({});
  await turn(hello, ai.ask, ["date-rooftop"]);
  assert.ok(!ai.calls[0].candidates.some((c) => c.place.id === "date-rooftop"));
});

test("a follow-up question is passed on while questions are left", async () => {
  const question = { text: "With friends or on a date?", options: ["Friends", "Date"] };
  const result = await turn(hello, fakeAi({ followUpQuestion: question, mainPick: null }).ask);
  assert.deepEqual(result.question, question);
  assert.equal(result.pick, undefined);
});

test("after the one question Spotly must pick, even if the AI asks again", async () => {
  const messages: TurnMessage[] = [
    { role: "user", text: "hi" },
    { role: "assistant", text: "Ok!", question: "Who with?" },
    { role: "user", text: "a friend" },
    { role: "assistant", text: "Nice.", question: "Inside or outside?" },
    { role: "user", text: "inside" },
  ];
  const ai = fakeAi({ followUpQuestion: { text: "One more?", options: ["a", "b"] }, mainPick: null });
  const result = await turn(messages, ai.ask);
  assert.equal(ai.calls[0].questionsLeft, 0);
  assert.equal(result.question, undefined);
  assert.ok(result.pick); // our rules picked the best fit
});

test("off-topic: only a reply, no pick", async () => {
  const result = await turn(hello, fakeAi({ offTopic: true, reply: "I only do places!", mainPick: null }).ask);
  assert.deepEqual(result, { reply: "I only do places!" });
});

test("AI busy: a friendly message instead of a crash", async () => {
  const result = await turn(hello, async () => ({ ok: false, reason: "busy" }));
  assert.match(result.reply, /minute/);
  assert.equal(result.pick, undefined);
});

test("after 'Show another' the language comes from the user's own words, not the button text", async () => {
  const ai = fakeAi({});
  const messages: TurnMessage[] = [
    { role: "user", text: "მშვიდი ადგილი სამუშაოდ" },
    { role: "assistant", text: "აი, კარგი ადგილი." },
    { role: "user", text: SHOW_ANOTHER_MESSAGE },
  ];
  await turn(messages, ai.ask);
  assert.equal(ai.calls[0].languageText, "მშვიდი ადგილი სამუშაოდ");
});

test("filled-up alternatives and empty AI lines: a few words from the place's facts, in the user's language", async () => {
  const onlyMain = { alternatives: [] };
  const english = await turn(hello, fakeAi(onlyMain).ask);
  assert.ok(english.pick?.alternatives.every((a) => /cafe/i.test(a.difference)));

  const georgian = await turn([{ role: "user", text: "პაემნისთვის ადგილი" }], fakeAi(onlyMain).ask);
  assert.ok(georgian.pick?.alternatives.every((a) => /კაფე/.test(a.difference)));

  const emptyLine = await turn(hello, fakeAi({ alternatives: [{ placeId: "date-wine-bar", difference: "" }] }).ask);
  assert.equal(emptyLine.pick?.alternatives[0].difference, "Cafe");

  assert.equal(shortFacts(makePlace("x", { kind: "bar", vibe: "calm", view: true, category: "Restaurant" }), "ბარი"), "მშვიდი ბარი, ხედით, საჭმლითაც");
  assert.equal(shortFacts(makePlace("y", { kind: "park", vibe: "lively" }), "a park"), "Lively park");
});

test("last places that fit: noMoreLeft is true", async () => {
  // 3 date places in total: main + 2 alternatives = all of them
  const result = await turn(hello, fakeAi({}).ask);
  assert.equal(result.pick?.noMoreLeft, true);
});

test("Show another with nothing left: a message instead of an unrelated place", async () => {
  const shown = ["date-rooftop", "date-wine-bar", "date-garden"];
  const result = await turn(hello, fakeAi({ mainPick: { placeId: "friends-billiards", why: "..." } }).ask, shown);
  assert.equal(result.pick, undefined);
  assert.match(result.reply, /everything that fits/);
});

test("Good to know: kept for the AI's own main pick, dropped when another place takes its place", async () => {
  const kept = await turn(hello, fakeAi({ mainPick: { placeId: "date-rooftop", why: "View.", goodToKnow: "Steep stairs." } }).ask);
  assert.equal(kept.pick?.main.goodToKnow, "Steep stairs.");

  // The AI's main pick is a work café (wrong for a date) → its alternative is used, without the café's note
  const swapped = await turn(
    hello,
    fakeAi({ mainPick: { placeId: "work-cafe", why: "...", goodToKnow: "Slow service." } }).ask,
  );
  assert.equal(swapped.pick?.main.place.id, "date-wine-bar");
  assert.equal(swapped.pick?.main.goodToKnow, "");
});

test("spot: kept only if it's a real venue inside the main pick (any letter case)", async () => {
  const withSpots = [
    ...places,
    makePlace("big-hall", { occasions: ["date"], spots: [{ name: "KAOS Bar", kind: "live music" }] }),
  ];
  const ask = (spot: string) =>
    fakeAi({ mainPick: { placeId: "big-hall", why: "Music tonight.", spot } }).ask;
  const run = (spot: string) => runTurn({ messages: hello, excludeIds: [], places: withSpots, now, weather: null, ask: ask(spot) });
  assert.equal((await run("kaos bar")).pick?.main.spot, "KAOS Bar");
  assert.equal((await run("Made-up Bar")).pick?.main.spot, null);
});

test("Spotly's own texts (AI busy) follow the user's language", async () => {
  const busy = async (): Promise<AiResult> => ({ ok: false, reason: "busy" });
  const ka = await turn([{ role: "user", text: "სად წავიდე?" }], busy);
  assert.match(ka.reply, /[Ⴀ-ჿ]/);
  const en = await turn(hello, busy);
  assert.match(en.reply, /overloaded/);
});

test("voice message: the audio goes to the AI, what it heard comes back; not understood → ask again, no pick", async () => {
  const audio = { mimeType: "audio/webm", data: "AAAA" };
  const voice: TurnMessage[] = [{ role: "user", text: "", audio }];

  const heardIt = fakeAi({ heard: "სად წავიდე პაემანზე?" });
  const result = await turn(voice, heardIt.ask);
  assert.equal(result.heard, "სად წავიდე პაემანზე?");
  assert.ok(result.pick);
  assert.deepEqual(heardIt.calls[0].messages[0].audio, audio);
  assert.equal(heardIt.calls[0].languageText, ""); // the AI hears the language itself

  const unclear = await turn(voice, fakeAi({ heard: "", reply: "" }).ask);
  assert.equal(unclear.heard, "");
  assert.equal(unclear.pick, undefined);
  assert.match(unclear.reply, /didn't catch/);
});

test("today's free limit used up: a clear message, in the microphone's language for a recording", async () => {
  const limit = async (): Promise<AiResult> => ({ ok: false, reason: "limit" });
  const typed = await turn([{ role: "user", text: "სად წავიდე?" }], limit);
  assert.match(typed.reply, /უფასო/);
  const voice = await runTurn({
    messages: [{ role: "user", text: "", audio: { mimeType: "audio/webm", data: "AAAA" } }],
    excludeIds: [], places, now, weather: null, ask: limit, voiceLanguage: "ka",
  });
  assert.match(voice.reply, /უფასო/);
});

test("a question: if the AI also asks it in the lead-in, the lead-in is replaced, so it isn't said twice", async () => {
  const question = { text: "ვისთან ერთად?", options: ["მეგობრებთან", "მარტო"] };
  const doubled = await turn([{ role: "user", text: "სად წავიდე?" }], fakeAi({ reply: "ვისთან ერთად მიდიხარ?", mainPick: null, followUpQuestion: question }).ask);
  assert.equal(doubled.reply, "კარგი.");
  const fine = await turn(hello, fakeAi({ reply: "Nice, a date!", mainPick: null, followUpQuestion: { text: "Calm or lively?", options: ["Calm", "Lively"] } }).ask);
  assert.equal(fine.reply, "Nice, a date!");
});

test("the AI gets closed places by name and hears which open ones close soon; the nudge reaches the browser", async () => {
  const closesAt = (time: string) => ({ mon: time, tue: time, wed: time, thu: time, fri: time, sat: time, sun: time });
  const list = [
    makePlace("open-long", { occasions: ["date"], hours: closesAt("09:00–23:00") }),
    makePlace("closes-soon", { occasions: ["date"], hours: closesAt("09:00–16:30") }),
    makePlace("closed-now", { name: "Night Bar", hours: closesAt("19:00–02:00") }),
    makePlace("no-hours", { name: "Mystery", hours: null }),
  ];
  const ai = fakeAi({ preferences: {}, mainPick: { placeId: "open-long", why: "Good." }, alternatives: [], nudge: "Tell me more." });
  const reply = await runTurn({ messages: hello, excludeIds: [], places: list, now, weather: null, ask: ai.ask });
  const asked = ai.calls[0];
  assert.deepEqual(asked.closedNow, [
    { name: "Night Bar", status: "Opens at 19:00" },
    { name: "Mystery", status: "hours unknown" },
  ]);
  assert.equal(asked.candidates.find((c) => c.place.id === "closes-soon")?.closesInMinutes, 90);
  assert.equal(asked.candidates.find((c) => c.place.id === "open-long")?.closesInMinutes, undefined);
  assert.equal(reply.pick?.nudge, "Tell me more.");
});

test("the nudge only stays while we don't know what they're going out for, and not after Show another", async () => {
  const pick = { mainPick: { placeId: "date-rooftop", why: "Good." }, alternatives: [], nudge: "Tell me more." };
  const known = await turn(hello, fakeAi({ ...pick, preferences: { occasion: "date" } }).ask);
  assert.equal(known.pick?.nudge, "");
  const open = await turn(hello, fakeAi({ ...pick, preferences: {} }).ask);
  assert.equal(open.pick?.nudge, "Tell me more.");
  const fun = await turn([{ role: "user", text: "something fun" }], fakeAi({ ...pick, mainPick: { placeId: "friends-billiards", why: "Good." }, preferences: { occasion: "fun" } }).ask);
  assert.equal(fun.pick?.nudge, "Tell me more."); // "fun" is a mood: we still don't know who they're with
  const another = await turn(hello, fakeAi({ ...pick, preferences: {} }).ask, ["work-cafe"]);
  assert.equal(another.pick?.nudge, "");
});

test("reacting to the place on screen: 'food too' keeps the feel, 'something different' drops what was shown", async () => {
  const list = [
    makePlace("quiet-wine", { occasions: ["date"], vibe: "calm", category: "Wine bar" }),
    makePlace("quiet-bistro", { occasions: ["date"], vibe: "calm", category: "Restaurant" }),
    makePlace("loud-grill", { occasions: ["date"], vibe: "lively", category: "Restaurant" }),
  ];
  const go = (answer: Partial<AiAnswer>) =>
    runTurn({ messages: hello, excludeIds: [], places: list, now, weather: null, ask: fakeAi(answer).ask, lastPickId: "quiet-wine", shownIds: ["quiet-wine"] });

  // The AI's pick has the opposite feel of what's on screen: the same-feel place takes over
  const food = await go({ refine: "add", preferences: { wantsFood: true }, mainPick: { placeId: "loud-grill", why: "Food." }, alternatives: [] });
  assert.equal(food.pick?.main.place.id, "quiet-bistro");

  // Tells the AI what's on screen
  const ai = fakeAi({ refine: "add", preferences: {}, mainPick: { placeId: "quiet-wine", why: "Yes." }, alternatives: [] });
  await runTurn({ messages: hello, excludeIds: [], places: list, now, weather: null, ask: ai.ask, lastPickId: "quiet-wine" });
  assert.equal(ai.calls[0].lastPick?.id, "quiet-wine");

  // "Different": the shown place can't come back, even if the AI picks it
  const other = await go({ refine: "different", preferences: {}, mainPick: { placeId: "quiet-wine", why: "Again." }, alternatives: [] });
  assert.notEqual(other.pick?.main.place.id, "quiet-wine");
  assert.ok(!other.pick?.alternatives.some((a) => a.place.id === "quiet-wine"));
});

test("named area: only there; nothing open there → the same wishes elsewhere", async () => {
  const list = [
    makePlace("in-vake", { occasions: ["date"], lat: 41.7085, lng: 44.7625 }),
    makePlace("in-old-town", { occasions: ["date"], lat: 41.6905, lng: 44.808 }),
  ];
  const go = (area: "Vake" | "Isani") =>
    runTurn({ messages: hello, excludeIds: [], places: list, now, weather: null, ask: fakeAi({ preferences: { occasion: "date", area }, mainPick: null, alternatives: [] }).ask });
  assert.equal((await go("Vake")).pick?.main.place.id, "in-vake");
  assert.ok(await go("Isani").then((r) => r.pick?.main.place.id));
});

test("an opening line said before isn't said again", async () => {
  const history: TurnMessage[] = [{ role: "user", text: "a date" }, { role: "assistant", text: "Try this." }, { role: "user", text: "another" }];
  const again = await turn(history, fakeAi({ reply: "Try this." }).ask);
  assert.equal(again.reply, "How about this one?");
  const fresh = await turn(history, fakeAi({ reply: "This one has a garden." }).ask);
  assert.equal(fresh.reply, "This one has a garden.");
});

test("on a date with no activity, a 1-out-of-3 place is swapped for a better fit; a walk picks the park", async () => {
  const datePlaces = [
    makePlace("calm-cafe", { kind: "cafe", vibe: "calm", occasions: ["date"] }),
    makePlace("park", { kind: "park", setting: "both", occasions: ["date", "relax"] }),
  ];
  const run = (answer: Partial<AiAnswer>, messages = hello) =>
    runTurn({ messages, excludeIds: [], places: datePlaces, now, weather: null, ask: fakeAi(answer).ask });

  const plain = await run({ mainPick: { placeId: "park", why: "Green." }, alternatives: [] });
  assert.equal(plain.pick?.main.place.id, "calm-cafe");
  // The walk must be in their own words (lib/said-activity.ts): the AI saying "walk" alone isn't enough
  const walkAnswer: Partial<AiAnswer> = { preferences: { occasion: "date", activity: "walk" }, mainPick: { placeId: "park", why: "Green." }, alternatives: [] };
  const walk = await run(walkAnswer, [{ role: "user", text: "A walk on a date" }]);
  assert.equal(walk.pick?.main.place.id, "park");
  const notSaid = await run(walkAnswer);
  assert.equal(notSaid.pick?.main.place.id, "calm-cafe");
});

test("'coffee, then a walk': the nearest open park within 20 minutes, with a line in the user's language", async () => {
  const near = { lat: 41.7085, lng: 44.7625 };
  const afterPlaces = [
    makePlace("cafe", { kind: "cafe", occasions: ["date"], ...near }),
    makePlace("park-close", { kind: "park", setting: "both", occasions: ["relax"], lat: 41.7105, lng: 44.7625 }), // ~200 m
    makePlace("park-far", { kind: "park", setting: "both", occasions: ["relax"], lat: 41.75, lng: 44.80 }), // ~6 km
  ];
  const run = (text: string, after?: AiAnswer["after"]) =>
    runTurn({
      messages: [{ role: "user", text }], excludeIds: [], places: afterPlaces, now, weather: null,
      ask: fakeAi({ preferences: { occasion: "date", activity: "coffee" }, after, mainPick: { placeId: "cafe", why: "ყავა." }, alternatives: [] }).ask,
    });

  const ka = await run("ყავა და მერე გასეირნება", "walk");
  assert.equal(ka.pick?.after?.place.id, "park-close");
  assert.ok(ka.pick!.after!.minutes <= 5);
  assert.match(ka.pick!.after!.line, /park-close.*წუთის სავალზეა/);

  const en = await run("Coffee then a walk", "walk");
  assert.match(en.pick!.after!.line, /park-close is about a \d+-minute walk/);

  // Nothing said about afterwards → no line. Only far parks → no line either.
  assert.equal((await run("Coffee")).pick?.after, null);
  const onlyFar = findAfterPlace(afterPlaces[0], "walk", rankPlaces([afterPlaces[2]], {}, { now }), "date", "");
  assert.equal(onlyFar, null);
});

test("'wait', 'hmm' or just 'hi' is not a request yet: no place and no AI call", async () => {
  for (const text of ["მოიცა", "მოიცა...", "ჰმმ", "Wait!", "hmm", "სალამი", "hi"]) {
    const ai = fakeAi({});
    const result = await turn([{ role: "user", text }], ai.ask);
    assert.equal(result.pick, undefined, text);
    assert.equal(result.listening, true, text);
    assert.equal(ai.calls.length, 0, text);
  }
  const georgian = await turn([{ role: "user", text: "მოიცა" }], fakeAi({}).ask);
  assert.match(georgian.reply, /გისმენ/);
});

test("a greeting gets a greeting back", async () => {
  assert.equal(notARequestYet("hello hello გამარჯობა hello"), "greeting");
  assert.equal(notARequestYet("hey there spotly"), "greeting");
  assert.equal(notARequestYet("ერთი წუთი"), "filler");
  assert.equal(notARequestYet("hi, somewhere for a date"), null);
  const ka = await turn([{ role: "user", text: "გამარჯობა" }], fakeAi({}).ask);
  assert.match(ka.reply, /^გამარჯობა!/);
  const en = await turn([{ role: "user", text: "Hello!" }], fakeAi({}).ask);
  assert.match(en.reply, /^Hi!/);
  const audio = { data: "AAAA", mimeType: "audio/webm" };
  const spoken = await turn([{ role: "user", text: "", audio }], fakeAi({ heard: "hello hello გამარჯობა", reply: "კი, გისმენ." }).ask);
  assert.match(spoken.reply, /^გამარჯობა!/);
  assert.equal(spoken.pick, undefined);
});

test("a real wish with a filler in it is still a request", async () => {
  const ai = fakeAi({});
  const result = await turn([{ role: "user", text: "მოიცა, ყავა მინდა" }], ai.ask);
  assert.equal(ai.calls.length, 1);
  assert.ok(result.pick);
});

test("the AI says it's not a request yet (or a recording was just 'wait'): no place", async () => {
  const flagged = await turn(hello, fakeAi({ listening: true, mainPick: null, alternatives: [], reply: "I'm listening." }).ask);
  assert.equal(flagged.pick, undefined);
  assert.equal(flagged.reply, "I'm listening.");
  const audio = { data: "AAAA", mimeType: "audio/webm" };
  const recorded = await turn([{ role: "user", text: "", audio }], fakeAi({ heard: "მოიცა" }).ask);
  assert.equal(recorded.pick, undefined);
  assert.equal(recorded.listening, true);
});

test("one nudge per conversation: after Spotly already asked something, no second nudge", async () => {
  const nudging = { preferences: {}, mainPick: { placeId: "date-rooftop", why: "Good." }, alternatives: [], nudge: "Work or rest?" };
  const first = await turn([{ role: "user", text: "Somewhere nice" }], fakeAi(nudging).ask);
  assert.equal(first.pick?.nudge, "Work or rest?");
  const second = await turn(
    [
      { role: "user", text: "Somewhere nice" },
      { role: "assistant", text: "Try this. Coffee, food or a drink?" },
      { role: "user", text: "More coffee" },
    ],
    fakeAi(nudging).ask,
  );
  assert.equal(second.pick?.nudge, "");
});

// ---------- "Not too far" (lib/reach.ts) ----------
// Freedom Square, 0.009° of latitude ≈ 1 km north. On foot: 1.5 km.
const FREEDOM_SQUARE = { lat: 41.6934, lng: 44.8015 };
const north = (km: number) => ({ lat: FREEDOM_SQUARE.lat + km * 0.009, lng: FREEDOM_SQUARE.lng });
const onFoot = { from: FREEDOM_SQUARE, transport: "foot" as const };
const CLOSED = { mon: "Closed", tue: "Closed", wed: "Closed", thu: "Closed", fri: "Closed", sat: "Closed", sun: "Closed" };

test("with a location, a date place beyond the walking limit is left out", async () => {
  const around = [
    makePlace("near-date", { occasions: ["date"], ...north(0.6) }),
    makePlace("far-date", { occasions: ["date"], ...north(5) }),
  ];
  const { ask, calls } = fakeAi({ mainPick: { placeId: "far-date", why: "..." }, alternatives: [] });
  const result = await runTurn({ messages: hello, excludeIds: [], places: around, now, weather: null, ask, reach: onFoot });
  assert.deepEqual(calls[0].candidates.map((c) => c.place.id), ["near-date"]); // the AI never even sees the far one
  assert.equal(result.pick?.main.place.id, "near-date");
  assert.equal(result.pick?.farther, ""); // within the limit: no line
});

test("nothing within the limit: widened, and our own line says how far (English and Georgian)", async () => {
  const around = [makePlace("date-2km", { occasions: ["date"], ...north(2) })];
  const ask = fakeAi({ mainPick: { placeId: "date-2km", why: "..." }, alternatives: [] }).ask;
  const en = await runTurn({ messages: hello, excludeIds: [], places: around, now, weather: null, ask, reach: onFoot });
  assert.equal(en.pick?.main.place.id, "date-2km");
  assert.equal(en.pick?.farther, "Nothing that close; this one is about 2 km away in a straight line, so a taxi or a bus may be easier.");
  const ka = await runTurn({ messages: [{ role: "user", text: "პაემნისთვის სადმე" }], excludeIds: [], places: around, now, weather: null, ask, reach: onFoot });
  assert.equal(ka.pick?.farther, "ასე ახლოს ვერაფერი ვიპოვე, ეს დაახლოებით 2 კმ-შია პირდაპირი ხაზით, ამიტომ ტაქსით ან ავტობუსით წასვლა ჯობია.");
});

test("the farther line: the real distance, never 'a bit'; a taxi or bus only for someone on foot", async () => {
  const around = [makePlace("date-9km", { occasions: ["date"], ...north(9) })];
  const ask = fakeAi({ mainPick: { placeId: "date-9km", why: "..." }, alternatives: [] }).ask;
  const by = (transport: "foot" | "bus" | null) =>
    runTurn({ messages: hello, excludeIds: [], places: around, now, weather: null, ask, reach: { from: FREEDOM_SQUARE, transport } });
  assert.equal((await by("foot")).pick?.farther, "Nothing that close; this one is about 9 km away in a straight line, so a taxi or a bus may be easier.");
  assert.equal((await by("bus")).pick?.farther, "Nothing that close; this one is about 9 km away in a straight line.");
  assert.equal((await by(null)).pick?.farther, "Nothing that close; this one is about 9 km away in a straight line."); // Skip = taxi
  for (const transport of ["foot", "bus", null] as const) assert.doesNotMatch((await by(transport)).pick?.farther ?? "", /a bit/);
});

test("no location: no distance filter, no line (same as before)", async () => {
  const around = [makePlace("date-far", { occasions: ["date"], ...north(30) })];
  const ask = fakeAi({ mainPick: { placeId: "date-far", why: "..." }, alternatives: [] }).ask;
  const result = await runTurn({ messages: hello, excludeIds: [], places: around, now, weather: null, ask });
  assert.equal(result.pick?.main.place.id, "date-far");
  assert.equal(result.pick?.farther, "");
});

test("when widened, the other must-haves still apply: never a closed, pricey or already shown place because it's closer", async () => {
  const around = [
    makePlace("near-closed", { occasions: ["date"], hours: CLOSED, ...north(0.3) }),
    makePlace("near-pricey", { occasions: ["date"], priceLevel: "80–100 ₾", ...north(0.5) }),
    makePlace("near-shown", { occasions: ["date"], ...north(0.7) }),
    makePlace("far-cheap", { occasions: ["date"], priceLevel: "5–10 ₾", ...north(2.6) }),
  ];
  // Money is tight; the AI even picks the near pricey one
  const ask = fakeAi({ preferences: { occasion: "date", lowBudget: true }, mainPick: { placeId: "near-pricey", why: "..." }, alternatives: [] }).ask;
  const result = await runTurn({ messages: hello, excludeIds: ["near-shown"], places: around, now, weather: null, ask, reach: onFoot });
  assert.equal(result.pick?.main.place.id, "far-cheap");
  assert.match(result.pick?.farther ?? "", /about 2\.6 km/);
});

// Variety (step 8): the last main places this browser was shown
const recentTurn = (ask: (i: AiInput) => Promise<AiResult>, recentIds: string[], extra: Partial<Parameters<typeof runTurn>[0]> = {}) =>
  runTurn({ messages: hello, excludeIds: [], places, now, weather: null, ask, recentIds, ...extra });

test("variety: a place in the last 5 is skipped, and the AI doesn't see it", async () => {
  const ai = fakeAi({ alternatives: [] });
  const result = await recentTurn(ai.ask, ["date-rooftop"]);
  assert.ok(!ai.calls[0].candidates.some((c) => c.place.id === "date-rooftop"));
  assert.notEqual(result.pick?.main.place.id, "date-rooftop");
  assert.ok(!result.pick?.alternatives.some((a) => a.place.id === "date-rooftop"));
  assert.ok(result.pick?.main.place.occasions.includes("date"));
});

test("variety: if nothing else fits, a recent place is used again", async () => {
  const result = await recentTurn(fakeAi({}).ask, ["date-rooftop", "date-wine-bar", "date-garden"]);
  assert.ok(["date-rooftop", "date-wine-bar", "date-garden"].includes(result.pick?.main.place.id ?? ""));
});

test("variety: the place on screen and a place the user names are not skipped", async () => {
  const named = places.map((p) => (p.id === "date-rooftop" ? { ...p, name: "Sky Roof | Old Town" } : p));
  const result = await runTurn({ messages: [{ role: "user", text: "back to sky roof please" }], excludeIds: [], places: named, now, weather: null, ask: fakeAi({}).ask, recentIds: ["date-rooftop"] });
  assert.equal(result.pick?.main.place.id, "date-rooftop");
  const onScreen = await recentTurn(fakeAi({}).ask, ["date-rooftop"], { lastPickId: "date-rooftop" });
  assert.equal(onScreen.pick?.main.place.id, "date-rooftop");
});

test("variety: no list → the same pick as before", async () => {
  const before = await turn(hello, fakeAi({}).ask);
  const empty = await recentTurn(fakeAi({}).ask, []);
  assert.equal(empty.pick?.main.place.id, before.pick?.main.place.id);
});

test("transport (step 7): the button decides the limit; Skip uses the taxi distance", async () => {
  const around = [
    makePlace("near-date", { occasions: ["date"], ...north(0.6) }),
    makePlace("bus-date", { occasions: ["date"], ...north(3) }),
    makePlace("taxi-date", { occasions: ["date"], ...north(6) }),
    makePlace("car-date", { occasions: ["date"], ...north(9) }),
  ];
  const seen = async (transport: "foot" | "bus" | "taxi" | "car" | null) => {
    const { ask, calls } = fakeAi({ mainPick: { placeId: "near-date", why: "..." }, alternatives: [] });
    await runTurn({ messages: hello, excludeIds: [], places: around, now, weather: null, ask, reach: { from: FREEDOM_SQUARE, transport } });
    return calls[0].candidates.map((c) => c.place.id).sort();
  };
  assert.deepEqual(await seen("foot"), ["near-date"]);
  assert.deepEqual(await seen("bus"), ["bus-date", "near-date"]);
  assert.deepEqual(await seen("taxi"), ["bus-date", "near-date", "taxi-date"]);
  assert.deepEqual(await seen(null), await seen("taxi")); // Skip
  assert.deepEqual(await seen("car"), ["bus-date", "car-date", "near-date", "taxi-date"]);
});

// ---------- An activity the user never said (the Luza case, 22 Nov) ----------
// Real places, Sunday 20:40, on foot from a made-up point in Dighomi about 0.8 km from The Billiard Club LUZA
// (not anyone's real location). Only 2 places are within walking distance there, both games places.
const DIGHOMI = { lat: 41.785, lng: 44.76 };
const sundayEvening = new Date("2026-11-22T20:40+04:00");
const luzaAnswer = (activity: "games" | undefined): Partial<AiAnswer> => ({
  preferences: { occasion: "date", lowBudget: true, activity },
  mainPick: { placeId: "the-billiard-club-luza", why: "..." },
  alternatives: [],
  reply: "LUZA, then.",
});
const luzaTurn = (text: string, activity: "games" | undefined, from = DIGHOMI) =>
  runTurn({
    messages: [{ role: "user", text }], excludeIds: [], places: realPlaces, now: sundayEvening, weather: null,
    ask: fakeAi(luzaAnswer(activity)).ask, reach: { from, transport: "foot" },
  });

test("the Luza case: an invented 'games' doesn't beat the date; the search widens and says it's farther", async () => {
  const result = await luzaTurn("Cheap date idea", "games");
  assert.notEqual(result.pick?.main.place.id, "the-billiard-club-luza");
  assert.ok(result.pick?.main.place.occasions.includes("date"));
  assert.ok(distanceKm(DIGHOMI, result.pick!.main.place) > 1.5);
  assert.match(result.pick?.farther ?? "", /km away in a straight line, so a taxi or a bus/);
});

test("the user really says billiards on a date (English or Georgian): LUZA can pass", async () => {
  for (const text of ["let's play billiards on a date", "ბილიარდზე წავიდეთ პაემანზე"]) {
    const result = await luzaTurn(text, "games");
    assert.equal(result.pick?.main.place.id, "the-billiard-club-luza", text);
    assert.equal(result.pick?.farther, "", text);
  }
});

test("many fitting places within reach: the AI's fitting date pick stays, nothing changes", async () => {
  const result = await runTurn({
    messages: [{ role: "user", text: "Cheap date idea" }], excludeIds: [], places: realPlaces, now: sundayEvening, weather: null,
    ask: fakeAi({ preferences: { occasion: "date", lowBudget: true }, mainPick: { placeId: "cityhikers-specialty-coffee", why: "..." }, alternatives: [] }).ask,
    reach: { from: FREEDOM_SQUARE, transport: "foot" },
  });
  assert.equal(result.pick?.main.place.id, "cityhikers-specialty-coffee");
  assert.equal(result.pick?.farther, "");
});

test("the Luza case: the same input always gives the same answer", async () => {
  const a = await luzaTurn("Cheap date idea", "games");
  const b = await luzaTurn("Cheap date idea", "games");
  assert.equal(a.pick?.main.place.id, b.pick?.main.place.id);
  assert.deepEqual(a.pick?.alternatives.map((x) => x.place.id), b.pick?.alternatives.map((x) => x.place.id));
  assert.equal(a.pick?.farther, b.pick?.farther);
});

// ---------- The Zeche case (26 Nov) ----------
// "dinner date nice view" on foot from a made-up point in Didi Dighomi (not anyone's real location), Wednesday 20:00.
// Nothing for a dinner date within 3 km; before, the closest one won: Zeche, a lively hangout with no view, 9.2 km.
test("the Zeche case: past ×2, a date place with a view a bit farther beats the closest weak one", async () => {
  const DIDI_DIGHOMI = { lat: 41.795, lng: 44.745 };
  const ask = fakeAi({ preferences: { occasion: "date", wantsFood: true, wantsView: true }, mainPick: null, alternatives: [] }).ask;
  const result = await runTurn({
    messages: [{ role: "user", text: "dinner date nice view" }], excludeIds: [], places: realPlaces,
    now: new Date("2026-11-26T20:00+04:00"), weather: null, ask, reach: { from: DIDI_DIGHOMI, transport: "foot" },
  });
  const main = result.pick!.main.place;
  assert.notEqual(main.id, "zeche");
  assert.ok(main.view && main.occasions.includes("date"), main.id);
  assert.ok(distanceKm(DIDI_DIGHOMI, main) <= 9.2 * 1.5, main.id);
  assert.equal(result.pick!.alternatives.length, 2); // before: none (only one place was left)
  assert.match(result.pick!.farther, /km away in a straight line, so a taxi or a bus may be easier/);
});

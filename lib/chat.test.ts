// Tests for one conversation turn (lib/chat.ts) with a FAKE AI, so no internet and no quota.
// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import type { AiAnswer, AiInput, AiResult } from "./ai.ts";
import { runTurn, SHOW_ANOTHER_MESSAGE, type TurnMessage } from "./chat.ts";
import { makePlace } from "./test-places.ts";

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

test("filled-up alternatives: category text in English chats, no text in Georgian chats", async () => {
  const onlyMain = { alternatives: [] };
  const english = await turn(hello, fakeAi(onlyMain).ask);
  assert.equal(english.pick?.alternatives[0].difference, "Cafe");

  const georgian = await turn([{ role: "user", text: "პაემნისთვის ადგილი" }], fakeAi(onlyMain).ask);
  assert.equal(georgian.pick?.alternatives[0].difference, "");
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

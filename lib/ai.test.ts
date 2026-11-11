// Tests for checking the AI's answer (lib/ai.ts). No real AI call here. Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { answersInWrongLanguage, mixesUpFacts, parseAiAnswer, pcmToWav, transcribePrompt, whyTooThin, type AiInput } from "./ai.ts";
import { makePlace } from "./test-places.ts";
import { guessLanguage, isMainlyGeorgian, replyNamesOtherPlace } from "./language.ts";

const ours = new Set(["cafe", "park", "bar"]);

function answer(fields: Record<string, unknown> = {}) {
  return {
    offTopic: false,
    preferences: { occasion: "date", vibe: "unknown", setting: "any", wantsView: true, wantsFood: false },
    followUpQuestion: null,
    mainPick: { placeId: "cafe", why: "Quiet and cozy." },
    alternatives: [{ placeId: "park", difference: "outdoors" }],
    reply: "Here you go.",
    ...fields,
  };
}

test("a correct answer is kept, 'unknown' and 'any' become empty", () => {
  const result = parseAiAnswer(answer(), ours);
  assert.equal(result?.mainPick?.placeId, "cafe");
  assert.deepEqual(result?.preferences, {
    occasion: "date", vibe: undefined, setting: undefined, wantsView: true, wantsFood: false, lowBudget: false, wantsDrinks: false, area: undefined, activity: undefined, wantsEvent: false,
  });
});

test("a place that isn't in our list is thrown away (the AI can't invent places)", () => {
  const result = parseAiAnswer(
    answer({
      mainPick: { placeId: "made-up-place", why: "..." },
      alternatives: [{ placeId: "another-fake", difference: "x" }, { placeId: "bar", difference: "livelier" }],
    }),
    ours,
  );
  assert.equal(result?.mainPick, null);
  assert.deepEqual(result?.alternatives.map((a) => a.placeId), ["bar"]);
});

test("alternatives: no duplicates, not the main pick, at most 2", () => {
  const result = parseAiAnswer(
    answer({
      alternatives: [
        { placeId: "cafe", difference: "same as main" },
        { placeId: "park", difference: "a" },
        { placeId: "park", difference: "again" },
        { placeId: "bar", difference: "b" },
        { placeId: "bar", difference: "c" },
      ],
    }),
    ours,
  );
  assert.deepEqual(result?.alternatives.map((a) => a.placeId), ["park", "bar"]);
});

test("the wrong shape is discarded", () => {
  assert.equal(parseAiAnswer("just some text", ours), null);
  assert.equal(parseAiAnswer(answer({ reply: 42 }), ours), null);
  assert.equal(parseAiAnswer(null, ours), null);
});

test("language is guessed from the alphabet", () => {
  assert.equal(guessLanguage("სად წავიდე?"), "Georgian");
  assert.equal(guessLanguage("Куда пойти?"), "Russian");
  assert.match(guessLanguage("Something fun with friends"), /English/);
});

test("goodToKnow is kept (trimmed), and is empty when missing", () => {
  const ids = new Set(["cafe"]);
  const base = { offTopic: false, reply: "Hi", preferences: {}, followUpQuestion: null, alternatives: [] };
  const withNote = parseAiAnswer({ ...base, mainPick: { placeId: "cafe", why: "Nice.", goodToKnow: "  Cash only. " } }, ids);
  assert.equal(withNote?.mainPick?.goodToKnow, "Cash only.");
  const without = parseAiAnswer({ ...base, mainPick: { placeId: "cafe", why: "Nice." } }, ids);
  assert.equal(without?.mainPick?.goodToKnow, "");
});

test("voice: 'heard' is kept (trimmed), missing → empty", () => {
  assert.equal(parseAiAnswer(answer({ heard: "  სად წავიდე?  " }), ours)?.heard, "სად წავიდე?");
  assert.equal(parseAiAnswer(answer(), ours)?.heard, "");
});

test("Georgian message, a text with no Georgian in the answer: caught (English messages never are)", () => {
  const base = parseAiAnswer(answer({ reply: "აი, კარგი ადგილი.", mainPick: { placeId: "cafe", why: "მყუდრო და მშვიდია." }, alternatives: [] }), ours)!;
  const ka = { languageText: "სად წავიდე?" };
  assert.equal(answersInWrongLanguage(base, ka), false);
  assert.equal(answersInWrongLanguage({ ...base, mainPick: { placeId: "cafe", why: "Quiet and cozy." } }, ka), true);
  assert.equal(answersInWrongLanguage({ ...base, alternatives: [{ placeId: "bar", difference: "livelier" }] }, ka), true);
  // A voice message: the language comes from what the AI heard
  assert.equal(answersInWrongLanguage({ ...base, heard: "სად წავიდე?", reply: "Here you go." }, { languageText: "" }), true);
  assert.equal(answersInWrongLanguage({ ...base, reply: "Here you go." }, { languageText: "Where to?" }), false);
});

test("activity and 'after' are kept when they're known values, junk and 'none' become empty", () => {
  const good = parseAiAnswer(answer({ preferences: { occasion: "date", activity: "walk" }, after: "drinks" }), ours);
  assert.equal(good?.preferences.activity, "walk");
  assert.equal(good?.after, "drinks");
  const junk = parseAiAnswer(answer({ preferences: { activity: "swimming" }, after: "none" }), ours);
  assert.equal(junk?.preferences.activity, undefined);
  assert.equal(junk?.after, undefined);
});

test("mixed-up facts: a floor or a part of town from another place is caught", () => {
  // Weather Report-like bar in Vake on the 37th floor (coordinates near Vake's middle)
  const sky = makePlace("sky", { name: "Sky Bar", lat: 41.7085, lng: 44.7625, summary: "A sky bar on the 37th floor." });
  const input: Pick<AiInput, "candidates" | "messages"> = {
    candidates: [{ place: sky, openStatus: null }],
    messages: [{ role: "user", text: "სად დავლიო?" }],
  };
  const withWhy = (why: string) => parseAiAnswer(answer({ mainPick: { placeId: "sky", why }, alternatives: [] }), new Set(["sky"]))!;

  assert.equal(mixesUpFacts(withWhy("ვაკეში, 37-ე სართულზეა, ქალაქი ხელისგულზეა."), input), null);
  assert.match(mixesUpFacts(withWhy("მე-18 სართულზეა და ხედი აქვს."), input) ?? "", /floor 18/);
  assert.match(mixesUpFacts(withWhy("On the 18th floor with a view."), input) ?? "", /floor 18/);
  assert.match(mixesUpFacts(withWhy("ვერაზე მდებარე ბარია ხედით."), input) ?? "", /ვერაზე/);
  // "ვერა" alone also means "can't": not a part of town here
  assert.equal(mixesUpFacts(withWhy("ვერაფერი აჯობებს ამ ხედს."), input), null);
  // The user named Vera themselves (nothing open there, so Spotly says so): fine
  const askedVera = { ...input, messages: [{ role: "user" as const, text: "ვერაზე მინდა" }] };
  assert.equal(mixesUpFacts(withWhy("ვერაზე ღია არაფერია, ეს ვაკეშია."), askedVera), null);
});

test("a 'why' that's only a fragment is too thin (then the next model tries)", () => {
  const withWhy = (why: string) => parseAiAnswer(answer({ mainPick: { placeId: "cafe", why } }), ours)!;
  assert.equal(whyTooThin(withWhy("ღია ტერასა ხედით")), true);
  assert.equal(whyTooThin(withWhy("ღია ტერასაა ქალაქის ხედით, ამიტომ საღამოს ცოცხალი გარემოა.")), false);
  assert.equal(whyTooThin(parseAiAnswer(answer({ mainPick: null }), ours)!), false); // a question, no pick
});

test("mixed Georgian and English: the main language wins", () => {
  assert.equal(isMainlyGeorgian("მინდა რამე chill ადგილი, vibe-იანი"), true);
  assert.equal(isMainlyGeorgian("Fabrika-ში წავიდეთ თუ Zeche-ში?"), true);
  assert.equal(isMainlyGeorgian("მინდა Wine Factory"), true);
  assert.equal(isMainlyGeorgian("date-ზე მივდივარ, rooftop მინდა"), true);
  assert.equal(isMainlyGeorgian("Where can I get good ხაჭაპური tonight?"), false);
  assert.equal(isMainlyGeorgian("Where to get ხაჭაპური?"), false);
  assert.equal(isMainlyGeorgian("Something chill"), false);
  assert.equal(guessLanguage("მინდა რამე chill ადგილი"), "Georgian");
});

test("the reply names another place than the main pick", () => {
  const names = ["Cafe Mziuri", "cafe Madeleine", "Wine Factory N1"];
  assert.equal(replyNamesOtherPlace("A budget date? Cafe Madeleine works.", "Cafe Mziuri", names), "cafe Madeleine");
  assert.equal(replyNamesOtherPlace("A budget date? Cafe Mziuri works.", "Cafe Mziuri", names), null);
  assert.equal(replyNamesOtherPlace("Fun with friends: Wine Factory.", "Wine Factory N1", names), null);
  assert.equal(replyNamesOtherPlace("A cozy cafe, then.", "Cafe Mziuri", names), null); // "cafe" alone names nothing
  assert.equal(replyNamesOtherPlace("A quiet café in Vake.", "Coffee Lab | Paliashvili Str", ["Vake Park"]), null);
  assert.equal(replyNamesOtherPlace("Beer with friends? Try GG Spot.", "GG Spot", ["Process Craft Beer Bar"]), null);
});

test("raw voice sound gets a WAV header the browser can play", () => {
  const wav = pcmToWav(new Uint8Array([1, 0, 2, 0]), 24000);
  const view = new DataView(wav.buffer);
  assert.equal(new TextDecoder().decode(wav.slice(0, 4)), "RIFF");
  assert.equal(new TextDecoder().decode(wav.slice(8, 12)), "WAVE");
  assert.equal(view.getUint32(24, true), 24000); // samples per second
  assert.equal(view.getUint32(40, true), 4); // sound bytes
  assert.deepEqual([...wav.slice(44)], [1, 0, 2, 0]);
});

test("writing down a voice message: it knows our place names and never finishes the sentence", () => {
  const prompt = transcribePrompt(["Zeche", "Fabrika"]);
  assert.match(prompt, /Zeche; Fabrika/);
  assert.match(prompt, /Never add, finish, correct or reword/);
});

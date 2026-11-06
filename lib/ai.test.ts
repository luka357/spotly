// Tests for checking the AI's answer (lib/ai.ts). No real AI call here. Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { answersInWrongLanguage, parseAiAnswer } from "./ai.ts";
import { guessLanguage } from "./language.ts";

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
    occasion: "date", vibe: undefined, setting: undefined, wantsView: true, wantsFood: false, lowBudget: false, wantsDrinks: false, area: undefined,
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

import assert from "node:assert/strict";
import test from "node:test";
import { saidActivity } from "./said-activity.ts";

test("the Luza case: a date with no activity in it doesn't count as games", () => {
  assert.equal(saidActivity("Cheap date idea", "games"), false);
  assert.equal(saidActivity("იაფი პაემანი", "games"), false);
});

test("games in English: billiards, pool, ping pong, table tennis, foosball, board games", () => {
  for (const text of ["let's play billiards on a date", "Play pool tonight?", "a pool table somewhere", "ping pong with friends", "Ping-pong!", "table tennis", "foosball and beer", "board games"]) {
    assert.equal(saidActivity(text, "games"), true, text);
  }
  // A swimming pool or a pool party is not a game of pool
  assert.equal(saidActivity("a rooftop with a swimming pool", "games"), false);
  assert.equal(saidActivity("pool party", "games"), false);
});

test("Georgian: the stem may sit inside a word (prefixes and endings)", () => {
  assert.equal(saidActivity("ვითამაშოთ რამე", "games"), true); // ვი + თამაშ + ოთ
  assert.equal(saidActivity("ვითამაშებთ ბილიარდს", "games"), true);
  assert.equal(saidActivity("ბილიარდზე წავიდეთ პაემანზე", "games"), true);
  assert.equal(saidActivity("ბოულინგი მეგობრებთან", "games"), true);
  assert.equal(saidActivity("გავისეირნოთ პარკში", "walk"), true);
  assert.equal(saidActivity("ყავის დალევა მინდა", "coffee"), true);
  assert.equal(saidActivity("ჩოგბურთი ვითამაშოთ", "sport"), true);
});

test("Georgian in Latin letters", () => {
  assert.equal(saidActivity("vitamashot rame", "games"), true);
  assert.equal(saidActivity("bilardi sadme", "games"), true);
  assert.equal(saidActivity("gaseirneba minda", "walk"), true);
});

test("look-alikes don't count: parking, walking distance, on foot, პარკინგი", () => {
  assert.equal(saidActivity("somewhere with parking", "walk"), false);
  assert.equal(saidActivity("within walking distance", "walk"), false);
  assert.equal(saidActivity("we're on foot", "walk"), false);
  assert.equal(saidActivity("we're on foot", "sport"), false);
  assert.equal(saidActivity("პარკინგი აქვს?", "walk"), false);
  // A stem inside an English word isn't the word: "sidewalk" isn't a walk
  assert.equal(saidActivity("a cafe on the sidewalk", "walk"), false);
  // But a real walk next to parking still counts
  assert.equal(saidActivity("a walk, and parking for the car", "walk"), true);
});

test("each activity needs its own words: coffee is not games", () => {
  assert.equal(saidActivity("coffee somewhere quiet", "games"), false);
  assert.equal(saidActivity("billiards", "coffee"), false);
  assert.equal(saidActivity("", "walk"), false);
});

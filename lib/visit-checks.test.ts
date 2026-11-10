import assert from "node:assert/strict";
import test from "node:test";
import { spotlyTextIn } from "./language.ts";
import { makePlace } from "./test-places.ts";
import { checkVisits, type UsageRow } from "./visit-checks.ts";

const DAY = { mon: "09:00–21:00", tue: "09:00–21:00", wed: "09:00–21:00", thu: "09:00–21:00", fri: "09:00–21:00", sat: "09:00–21:00", sun: "09:00–21:00" };
const places = [
  makePlace("cafe-mziuri", { name: "Cafe Mziuri" }),
  makePlace("cafe-madeleine", { name: "cafe Madeleine", hours: DAY }),
  makePlace("fabrika", { name: "Fabrika Tbilisi" }),
  makePlace("mtatsminda-park", { name: "Mtatsminda Park" }),
];

let nextId = 1;
function turn(data: Record<string, unknown>, at = "2026-11-09T12:00:00+04:00", visit = "visit-one"): UsageRow {
  return { id: nextId++, created_at: at, visit, type: "turn", data: { text: "Cheap date idea", alternatives: [], ...data } };
}
const problems = (rows: UsageRow[]) => checkVisits(rows, places).map((f) => f.problem);

test("a good answer has no findings", () => {
  assert.deepEqual(problems([turn({ main: "cafe-mziuri", reply: "A budget date? Cafe Mziuri works.", seconds: 4 })]), []);
});

test("the Cafe Madeleine reply above the Cafe Mziuri card is found", () => {
  const rows = [turn({ main: "cafe-mziuri", reply: "A budget date? Cafe Madeleine works.", alternatives: ["cafe-madeleine"] })];
  const [finding] = checkVisits(rows, places);
  assert.equal(finding.problem, "names another place");
  assert.match(finding.detail, /cafe Madeleine/);
});

test("an English reply that doesn't name the pick is found, a Georgian one isn't checked", () => {
  assert.deepEqual(problems([turn({ main: "fabrika", reply: "Check this out." })]), ["doesn't name the pick"]);
  assert.deepEqual(problems([turn({ text: "მეგობრებთან", main: "fabrika", reply: "ფაბრიკა კარგი ვარიანტია." })]), []);
});

test("a name made only of common words counts when it's there whole", () => {
  assert.deepEqual(problems([turn({ main: "mtatsminda-park", reply: "Check out Mtatsminda Park for your walk." })]), []);
  assert.deepEqual(problems([turn({ main: "mtatsminda-park", reply: "A park in Vake." })]), ["doesn't name the pick"]);
});

test("replies from before the 'name the pick' rule aren't counted", () => {
  assert.deepEqual(problems([turn({ main: "fabrika", reply: "Check this out." }, "2026-11-08T14:00:00+04:00")]), []);
});

test("an answer in the other language is found", () => {
  assert.deepEqual(problems([turn({ text: "მინდა ყავა", main: "cafe-mziuri", reply: "Try Cafe Mziuri." })]), ["wrong language"]);
  assert.deepEqual(problems([turn({ text: "მინდა chill ადგილი", main: "fabrika", reply: "ფაბრიკა სცადე." })]), []);
});

test("a place shown while closed is found", () => {
  const late = "2026-11-09T23:30:00+04:00";
  const [finding] = checkVisits([turn({ main: "fabrika", reply: "Try Fabrika.", alternatives: ["cafe-madeleine"] }, late)], places);
  assert.equal(finding.problem, "closed place shown");
  assert.match(finding.detail, /cafe Madeleine/);
});

test("a card after a 'listening' line, our sorry texts, slow answers and used-up models are found", () => {
  assert.deepEqual(problems([turn({ text: "მოიცა", main: "fabrika", reply: spotlyTextIn("listening", "ka") })]), ["pick without a request"]);
  assert.deepEqual(problems([turn({ reply: spotlyTextIn("busy", "en") })]), ["no answer"]);
  assert.deepEqual(
    problems([turn({ main: "cafe-mziuri", reply: "Cafe Mziuri.", seconds: 26, tries: "gemini-3.5-flash limit 0.3s, gemini-3.8-flash busy 15.0s, gemini-3.5-flash-lite ok 2.1s" })]),
    ["slow", "daily limit hit"],
  );
});

test("'Show another' bringing back the same main pick is found, only within one visit", () => {
  const rows = [
    turn({ main: "cafe-mziuri", reply: "Cafe Mziuri." }),
    turn({ main: "cafe-mziuri", reply: "Cafe Mziuri.", showAnother: true }),
    turn({ main: "fabrika", reply: "Fabrika." }, undefined, "visit-two"),
    turn({ main: "cafe-mziuri", reply: "Cafe Mziuri.", showAnother: true }, undefined, "visit-two"),
  ];
  assert.deepEqual(problems(rows), ["same place again"]);
});

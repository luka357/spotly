import assert from "node:assert/strict";
import test from "node:test";
import { isRobot, readVisit, supabaseBase, withBrowser } from "./usage-log.ts";

test("the Supabase URL works however it was copied", () => {
  assert.equal(supabaseBase("https://abc123.supabase.co"), "https://abc123.supabase.co");
  assert.equal(supabaseBase("https://abc123.supabase.co/"), "https://abc123.supabase.co");
  assert.equal(supabaseBase("https://abc123.supabase.co/rest/v1/"), "https://abc123.supabase.co");
});

test("only plain random visit IDs are accepted", () => {
  assert.equal(readVisit("k3x9q0w1m2zt5lb8r4c"), "k3x9q0w1m2zt5lb8r4c");
  assert.equal(readVisit("short"), null);
  assert.equal(readVisit("<script>alert(1)</script>"), null);
  assert.equal(readVisit(42), null);
  assert.equal(readVisit(undefined), null);
});

test("robots (Vercel's screenshots, link previews) aren't noted, people are", () => {
  const visit = (agent: string) => new Request("https://x.test", { headers: { "user-agent": agent } });
  assert.equal(isRobot(visit("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/140.0 Safari/537.36")), true);
  assert.equal(isRobot(visit("TelegramBot (like TwitterBot)")), true);
  assert.equal(isRobot(visit("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1")), false);
  assert.equal(isRobot(new Request("https://x.test")), true); // no browser name at all
});

test("the browser ID is saved only when it's a valid one", () => {
  assert.deepEqual(withBrowser({ page: "/" }, "k3x9q0w1m2zt5lb8r4c"), { page: "/", browser: "k3x9q0w1m2zt5lb8r4c" });
  assert.deepEqual(withBrowser({ page: "/" }, "<b>"), { page: "/" });
  assert.deepEqual(withBrowser({ page: "/" }, undefined), { page: "/" });
});

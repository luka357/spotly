import assert from "node:assert/strict";
import test from "node:test";
import { readVisit, supabaseBase } from "./usage-log.ts";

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

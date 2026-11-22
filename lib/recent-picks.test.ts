import assert from "node:assert/strict";
import test from "node:test";
import { addRecent, loadRecent, readRecentIds, rememberPick, RECENT_MAX } from "./recent-picks.ts";

test("the list keeps only the last 5, newest last, no doubles", () => {
  let list: string[] = [];
  for (const id of ["a", "b", "c", "d", "e", "f"]) list = addRecent(list, id);
  assert.equal(RECENT_MAX, 5);
  assert.deepEqual(list, ["b", "c", "d", "e", "f"]);
  assert.deepEqual(addRecent(list, "c"), ["b", "d", "e", "f", "c"]); // shown again: moves to the end
});

test("only place ids come in from the browser, at most 5", () => {
  assert.deepEqual(readRecentIds(["a", 4, null, "b"]), ["a", "b"]);
  assert.deepEqual(readRecentIds(["1", "2", "3", "4", "5", "6", "7"]), ["3", "4", "5", "6", "7"]);
  assert.deepEqual(readRecentIds("a"), []);
  assert.deepEqual(readRecentIds(undefined), []);
});

test("works with a normal localStorage", () => {
  const store = new Map<string, string>();
  globalThis.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } as Storage;
  for (const id of ["a", "b", "c", "d", "e", "f"]) rememberPick(id);
  assert.deepEqual(loadRecent(), ["b", "c", "d", "e", "f"]);
});

test("works without localStorage (private mode, blocked or missing): empty list, nothing breaks", () => {
  const blocked = () => {
    throw new DOMException("blocked", "SecurityError");
  };
  globalThis.localStorage = { getItem: blocked, setItem: blocked } as unknown as Storage;
  assert.doesNotThrow(() => rememberPick("a"));
  assert.deepEqual(loadRecent(), []);
  // @ts-expect-error: no localStorage at all (like on the server)
  delete globalThis.localStorage;
  assert.doesNotThrow(() => rememberPick("a"));
  assert.deepEqual(loadRecent(), []);
});

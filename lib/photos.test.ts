// Tests for lib/photos.ts. Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { photoUrl } from "./photos.ts";

const base = "https://lh3.googleusercontent.com/grass-cs/AABkmLdbQm";

test("replaces the size at the end of a Google photo link", () => {
  assert.equal(photoUrl(`${base}=w224-h224-p-k-no`, 1200), `${base}=w1200`);
});

test("adds a size when the link has none", () => {
  assert.equal(photoUrl(base, 600), `${base}=w600`);
});

test("leaves other links alone", () => {
  assert.equal(photoUrl("https://example.com/a.jpg", 600), "https://example.com/a.jpg");
});

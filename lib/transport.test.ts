import assert from "node:assert/strict";
import test from "node:test";
import { MAX_KM, maxKmFor, readTransport } from "./transport.ts";

test("each way of going has its limit: foot 1.5, bus 4, taxi 7, car 10 km", () => {
  assert.deepEqual(MAX_KM, { foot: 1.5, bus: 4, taxi: 7, car: 10 });
  assert.equal(maxKmFor("foot"), 1.5);
  assert.equal(maxKmFor("car"), 10);
});

test("Skip or no answer uses the taxi distance", () => {
  assert.equal(maxKmFor(null), MAX_KM.taxi);
  assert.equal(maxKmFor(undefined), MAX_KM.taxi);
});

test("only known transports come in from the browser", () => {
  assert.equal(readTransport("bus"), "bus");
  assert.equal(readTransport("plane"), null);
  assert.equal(readTransport("toString"), null); // a name every object has, not a transport
  assert.equal(readTransport(4), null);
  assert.equal(readTransport(undefined), null);
});

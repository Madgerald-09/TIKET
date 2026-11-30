import assert from "node:assert/strict";
import test from "node:test";
import { canReserveCapacity } from "../src/lib/capacity.ts";

test("capacity accepts a group that exactly fills event and category inventory", () => {
  assert.equal(canReserveCapacity({ eventCapacity: 20, eventSold: 15, categoryCapacity: 10, categorySold: 5, quantity: 5 }), true);
});

test("capacity rejects overselling either event or selected category", () => {
  assert.equal(canReserveCapacity({ eventCapacity: 19, eventSold: 15, categoryCapacity: 10, categorySold: 5, quantity: 5 }), false);
  assert.equal(canReserveCapacity({ eventCapacity: 20, eventSold: 15, categoryCapacity: 9, categorySold: 5, quantity: 5 }), false);
});

test("capacity rejects invalid quantities and negative inventory", () => {
  assert.equal(canReserveCapacity({ eventCapacity: 20, eventSold: 15, categoryCapacity: 10, categorySold: 5, quantity: 0 }), false);
  assert.equal(canReserveCapacity({ eventCapacity: 20, eventSold: -1, categoryCapacity: 10, categorySold: 5, quantity: 1 }), false);
});

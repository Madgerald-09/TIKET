import assert from "node:assert/strict";
import test from "node:test";
import { eventTicketTypesInput } from "../src/lib/event-ticket-input.ts";

function ticket(name: string, capacity: number) {
  return { name, price: "3000", capacity: String(capacity), description: "" };
}

test("event ticket types allow ten distinct types totaling the maximum capacity", () => {
  const result = eventTicketTypesInput.safeParse(
    Array.from({ length: 10 }, (_, index) => ticket(`Type ${index + 1}`, 10000)),
  );
  assert.equal(result.success, true);
});

test("event ticket types reject duplicate names regardless of case", () => {
  const result = eventTicketTypesInput.safeParse([ticket("Regular", 1), ticket("regular", 1)]);
  assert.equal(result.success, false);
  if (!result.success) assert.ok(result.error.issues.some(issue => issue.message === "Ticket type names must be unique."));
});

test("event ticket types reject more than ten types and aggregate capacity above the limit", () => {
  assert.equal(eventTicketTypesInput.safeParse(
    Array.from({ length: 11 }, (_, index) => ticket(`Type ${index + 1}`, 1)),
  ).success, false);
  const overCapacity = eventTicketTypesInput.safeParse([ticket("Regular", 50001), ticket("VIP", 50000)]);
  assert.equal(overCapacity.success, false);
  if (!overCapacity.success) {
    assert.ok(overCapacity.error.issues.some(issue => issue.message === "Combined ticket quantity cannot exceed 100,000."));
  }
});

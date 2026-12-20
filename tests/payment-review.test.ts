import assert from "node:assert/strict";
import test from "node:test";
import { getPaymentReviewBlock, registrationStatusForPaymentDecision, shouldIssueTicketsForPaymentDecision } from "../src/lib/payment-review.ts";

const base = {
  status: "PENDING",
  reviewedAt: null,
  latestClarificationAt: null,
  decision: "REJECTED" as const,
  amountMatches: true,
};

test("payment rejection requires a non-empty reason", () => {
  assert.equal(getPaymentReviewBlock({ ...base, note: "  " }), "note-required");
  assert.equal(getPaymentReviewBlock({ ...base, note: "Transfer not found" }), null);
});

test("a payment cannot be rejected twice unless an attendee replied after an information request", () => {
  assert.equal(getPaymentReviewBlock({ ...base, status: "REJECTED", note: "Not received" }), "already-reviewed");
  const reviewedAt = new Date("2026-12-20T10:00:00Z");
  assert.equal(getPaymentReviewBlock({ ...base, status: "MORE_INFO_REQUESTED", reviewedAt, latestClarificationAt: reviewedAt, note: "Still not received" }), "already-reviewed");
  assert.equal(getPaymentReviewBlock({ ...base, status: "MORE_INFO_REQUESTED", reviewedAt, latestClarificationAt: new Date(reviewedAt.getTime() + 1), note: "Still not received" }), null);
});

test("review rejects mismatched amounts without allowing the decision to proceed", () => {
  assert.equal(getPaymentReviewBlock({ ...base, amountMatches: false, note: "Not received" }), "amount-mismatch");
});

test("only approval transitions a booking to approved and issues tickets", () => {
  assert.equal(registrationStatusForPaymentDecision("REJECTED"), "REJECTED");
  assert.equal(shouldIssueTicketsForPaymentDecision("REJECTED"), false);
  assert.equal(registrationStatusForPaymentDecision("APPROVED"), "APPROVED");
  assert.equal(shouldIssueTicketsForPaymentDecision("APPROVED"), true);
});

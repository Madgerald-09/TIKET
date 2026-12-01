import assert from "node:assert/strict";
import test from "node:test";
import { organizationReviewInput } from "../src/app/admin/organizations/review-input.ts";

test("organization review accepts both legacy CUID and UUID organization IDs", () => {
  const cuid = `c${"a".repeat(24)}`;
  const uuid = "550e8400-e29b-41d4-a716-446655440000";
  const verificationId = `c${"b".repeat(24)}`;

  assert.equal(organizationReviewInput.safeParse({ organizationId: cuid, verificationId, decision: "APPROVED" }).success, true);
  assert.equal(organizationReviewInput.safeParse({ organizationId: uuid, verificationId, decision: "APPROVED" }).success, true);
  assert.equal(organizationReviewInput.safeParse({ organizationId: "invalid-id", verificationId, decision: "APPROVED" }).success, false);
  assert.equal(organizationReviewInput.safeParse({ organizationId: uuid, decision: "APPROVED" }).success, false);
});

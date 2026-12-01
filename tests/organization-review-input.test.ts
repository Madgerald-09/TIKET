import assert from "node:assert/strict";
import test from "node:test";
import { organizationReviewInput } from "../src/app/admin/organizations/review-input.ts";

test("organization review accepts both legacy CUID and UUID organization IDs", () => {
  const cuid = `c${"a".repeat(24)}`;
  const uuid = "550e8400-e29b-41d4-a716-446655440000";

  assert.equal(organizationReviewInput.safeParse({ organizationId: cuid, decision: "APPROVED" }).success, true);
  assert.equal(organizationReviewInput.safeParse({ organizationId: uuid, decision: "APPROVED" }).success, true);
  assert.equal(organizationReviewInput.safeParse({ organizationId: "invalid-id", decision: "APPROVED" }).success, false);
});

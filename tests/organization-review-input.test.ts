import assert from "node:assert/strict";
import test from "node:test";
import { organizationReviewInput } from "../src/app/admin/organizations/review-input.ts";
import { organizationIdInput } from "../src/lib/organization-id.ts";

test("organization review accepts both legacy CUID and UUID organization IDs", () => {
  const cuid = `c${"a".repeat(24)}`;
  const uuid = "550e8400-e29b-41d4-a716-446655440000";
  const verificationId = `c${"b".repeat(24)}`;
  const submittedAt = "2026-12-01T10:00:00.000Z";

  assert.equal(organizationIdInput.safeParse(cuid).success, true);
  assert.equal(organizationIdInput.safeParse(uuid).success, true);
  assert.equal(organizationIdInput.safeParse("invalid-id").success, false);
  assert.equal(organizationReviewInput.safeParse({ organizationId: cuid, verificationId, submittedAt, decision: "APPROVED" }).success, true);
  assert.equal(organizationReviewInput.safeParse({ organizationId: uuid, verificationId, submittedAt, decision: "APPROVED" }).success, true);
  assert.equal(organizationReviewInput.safeParse({ organizationId: "invalid-id", verificationId, submittedAt, decision: "APPROVED" }).success, false);
  assert.equal(organizationReviewInput.safeParse({ organizationId: uuid, decision: "APPROVED" }).success, false);
  assert.equal(organizationReviewInput.safeParse({ organizationId: uuid, verificationId, submittedAt, decision: "MORE_INFO_REQUESTED" }).success, false);
  assert.equal(organizationReviewInput.safeParse({ organizationId: uuid, verificationId, submittedAt, decision: "MORE_INFO_REQUESTED", reason: " Please add a contact email. " }).success, true);
  assert.equal(organizationReviewInput.safeParse({ organizationId: uuid, verificationId, submittedAt, decision: "REJECTED" }).success, false);
});

import assert from "node:assert/strict";
import test from "node:test";
import { getRegistrationSuccessPath } from "../src/lib/registration-navigation.ts";

const reference = "TK-2026-D3EA8FA6B4D7CD90146F738C";

test("paid guest bookings go straight to their payment instructions", () => {
  assert.equal(getRegistrationSuccessPath(reference, false), `/registrations/${reference}/payment`);
});

test("free guest bookings go to booking status and preserve delivery state", () => {
  assert.equal(getRegistrationSuccessPath(reference, true, "email-sent"), `/registrations/${reference}?delivery=email-sent`);
  assert.equal(getRegistrationSuccessPath(reference, true), `/registrations/${reference}`);
});

test("booking references are URL encoded", () => {
  assert.equal(getRegistrationSuccessPath("TK/2026", false), "/registrations/TK%2F2026/payment");
});

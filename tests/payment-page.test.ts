import assert from "node:assert/strict";
import test from "node:test";
import { isPaidPaymentRegistration } from "../src/lib/payment-page-eligibility.ts";

test("a paid AWAITING_PAYMENT booking with a saved payment method can render payment instructions", () => {
  const registration = {
    status: "AWAITING_PAYMENT",
    expectedAmount: { toString: () => "150" },
    paymentMethodId: "method_saved_for_event",
  };

  assert.equal(isPaidPaymentRegistration(registration), true);
});

test("free bookings are not sent to the paid payment page", () => {
  assert.equal(isPaidPaymentRegistration({ status: "APPROVED", expectedAmount: 0 }), false);
});

test("a missing booking is not treated as a payable booking", () => {
  assert.equal(isPaidPaymentRegistration(null), false);
});

import test from "node:test";
import assert from "node:assert/strict";
import { calculateEventCheckout, snapshotPaymentDestination } from "../src/lib/event-checkout.ts";

test("free bookings have no amount and reject any nonzero ticket price", () => {
  assert.deepEqual(calculateEventCheckout({ paymentMode: "FREE", unitPrice: 0, quantity: 3 }), { free: true, amount: 0 });
  assert.throws(() => calculateEventCheckout({ paymentMode: "FREE", unitPrice: 5, quantity: 1 }), /Free events/);
});

test("paid bookings total the configured ticket price and reject zero priced ticket types", () => {
  assert.deepEqual(calculateEventCheckout({ paymentMode: "PAID", unitPrice: 125.5, quantity: 2 }), { free: false, amount: 251 });
  assert.throws(() => calculateEventCheckout({ paymentMode: "PAID", unitPrice: 0, quantity: 1 }), /positive ticket price/);
});

test("separate events keep their own immutable payment destination snapshots", () => {
  const first = snapshotPaymentDestination({ id: "method-a", name: "Bank A", accountHolder: "Account A", accountNumber: "1001", instructions: "Use booking code", externalUrl: null, currency: "ETB" });
  const second = snapshotPaymentDestination({ id: "method-b", name: "Wallet B", accountHolder: "Account B", accountNumber: "2002", instructions: "Use full name", externalUrl: "https://payments.example", currency: "USD" });
  assert.notDeepEqual(first, second);
  assert.equal(first.accountNumber, "1001");
  assert.equal(second.accountNumber, "2002");
  assert.equal(second.currency, "USD");
});

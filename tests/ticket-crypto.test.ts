import assert from "node:assert/strict";
import test from "node:test";
import { createTicketToken, matchesTicketToken, ticketTokenDigest, verifyTicketToken } from "../src/lib/ticket-crypto.ts";

const secret = "test-only-secret-that-is-at-least-32-bytes-long";

test("ticket QR tokens are signed for one ticket and verified without storing the plaintext", () => {
  const code = "TK-2026-ABCD1234";
  const token = createTicketToken(code, secret);
  assert.equal(verifyTicketToken(token, code, secret), true);
  assert.equal(verifyTicketToken(token, "TK-2026-OTHER", secret), false);
  assert.notEqual(ticketTokenDigest(token), ticketTokenDigest(createTicketToken("TK-2026-OTHER", secret)));
});

test("tampered QR tokens and weak server secrets are rejected", () => {
  const code = "TK-2026-ABCD1234";
  const token = createTicketToken(code, secret);
  assert.equal(verifyTicketToken(`${token.slice(0,-1)}x`, code, secret), false);
  assert.equal(verifyTicketToken(token, code, "short"), false);
  assert.throws(() => createTicketToken(code, "short"), /at least 32 characters/);
});

test("tickets remain valid across signing-secret rotation using current signatures or the stored token digest", () => {
  const code = "TK-2026-ROTATED1";
  const nextSecret = "another-test-secret-that-is-at-least-32-bytes-long";
  const tokenAtIssue = createTicketToken(code, secret);
  const storedDigest = ticketTokenDigest(tokenAtIssue);
  const regeneratedToken = createTicketToken(code, nextSecret);

  assert.notEqual(ticketTokenDigest(regeneratedToken), storedDigest);
  assert.equal(matchesTicketToken(regeneratedToken, code, storedDigest, nextSecret), true);
  assert.equal(matchesTicketToken(tokenAtIssue, code, storedDigest, nextSecret), true);
  assert.equal(matchesTicketToken(`${code}.invalid-signature`, code, storedDigest, nextSecret), false);
});

import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export function createTicketToken(ticketCode: string, secret = process.env.TICKET_QR_SECRET) {
  if (!secret || secret.length < 32) throw new Error("TICKET_QR_SECRET must contain at least 32 characters");
  const signature = createHmac("sha256", secret).update(ticketCode).digest("base64url");
  return `${ticketCode}.${signature}`;
}

export function ticketTokenDigest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function verifyTicketToken(token: string, code: string, secret = process.env.TICKET_QR_SECRET) {
  if (!secret || secret.length < 32 || !token.startsWith(`${code}.`)) return false;
  const actual = Buffer.from(token.slice(code.length + 1));
  const expected = Buffer.from(createTicketToken(code, secret).slice(code.length + 1));
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/**
 * Match a ticket token against its record. A current HMAC lets tickets keep
 * working after TICKET_QR_SECRET rotates, while the stored digest preserves
 * tokens printed before that rotation.
 */
export function matchesTicketToken(token: string, code: string, storedDigest: string, secret = process.env.TICKET_QR_SECRET) {
  if (!token.startsWith(`${code}.`)) return false;
  if (verifyTicketToken(token, code, secret)) return true;

  const actualDigest = Buffer.from(ticketTokenDigest(token), "hex");
  const expectedDigest = Buffer.from(storedDigest, "hex");
  return actualDigest.length === expectedDigest.length && timingSafeEqual(actualDigest, expectedDigest);
}

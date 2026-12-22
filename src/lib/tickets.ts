import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { withDatabaseContext, withRlsTransaction } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import { createTicketToken, matchesTicketToken, ticketTokenDigest } from "@/lib/ticket-crypto";
export { createTicketToken, matchesTicketToken, ticketTokenDigest, verifyTicketToken } from "@/lib/ticket-crypto";

type Tx = Prisma.TransactionClient;

export async function issueTicket(tx: Tx, input: {
  organizationId: string;
  eventId: string;
  registrationId: string;
  participantId: string;
  ticketCategoryId: string;
}) {
  const code = `TK-${randomBytes(9).toString("hex").toUpperCase()}`;
  const digest = ticketTokenDigest(createTicketToken(code));
  const id = randomUUID();
  const issuedAt = new Date();
  // Ticket read access is intentionally narrower than ticket issuance. Prisma
  // create() uses RETURNING and is rejected for a reviewer who may issue but
  // may not read ticket details. Both parameterized inserts still run under
  // the caller's signed RLS transaction.
  await tx.$executeRaw`INSERT INTO "Ticket" ("id", "organizationId", "eventId", "registrationId", "participantId", "ticketCategoryId", "ticketCode", "qrTokenDigest", "status", "issuedAt") VALUES (${id}, ${input.organizationId}, ${input.eventId}, ${input.registrationId}, ${input.participantId}, ${input.ticketCategoryId}, ${code}, ${digest}, 'ISSUED', ${issuedAt})`;
  await tx.$executeRaw`INSERT INTO "TicketStatusHistory" ("id", "ticketId", "actorId", "toStatus", "reason") VALUES (${randomUUID()}, ${id}, tiket_security.actor_id(), 'ISSUED', 'Registration approved')`;
  return { ...input, id, ticketCode: code, qrTokenDigest: digest, status: "ISSUED" as const, issuedAt, cancelledAt: null };
}

export async function getTicketForToken(token: string, registrationReference: string) {
  const separator = token.lastIndexOf(".");
  if (separator <= 0) return null;
  const code = token.slice(0, separator);
  return withDatabaseContext({ ticketCode: code, registrationReference }, async () => {
    const ticket = await withRlsTransaction(tx => tx.ticket.findFirst({
    where: { ticketCode: code },
    include: {
      registration: { select: { reference: true } },
      organization: { select: { name: true, logoKey: true } },
      event: { select: { name: true, startsAt: true, location: true } },
      participant: { select: { fullName: true } },
      ticketCategory: { select: { name: true } },
    },
    }));
    return ticket && ticket.registration.reference === registrationReference && matchesTicketToken(token, code, ticket.qrTokenDigest) ? ticket : null;
  });
}

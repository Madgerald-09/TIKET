import "server-only";
import { randomBytes } from "node:crypto";
import { prisma, withDatabaseContext } from "@/lib/prisma";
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
  const ticket = await tx.ticket.create({
    data: { ...input, ticketCode: code, qrTokenDigest: digest },
  });
  await tx.ticketStatusHistory.create({
    data: { ticketId: ticket.id, toStatus: "ISSUED", reason: "Registration approved" },
  });
  return ticket;
}

export async function getTicketForToken(token: string) {
  const separator = token.lastIndexOf(".");
  if (separator <= 0) return null;
  const code = token.slice(0, separator);
  return withDatabaseContext({ ticketCode: code }, async () => {
    const ticket = await prisma.ticket.findFirst({
    where: { ticketCode: code },
    include: {
      organization: { select: { name: true, logoKey: true } },
      event: { select: { name: true, startsAt: true, location: true } },
      participant: { select: { fullName: true } },
      ticketCategory: { select: { name: true } },
    },
    });
    return ticket && matchesTicketToken(token, code, ticket.qrTokenDigest) ? ticket : null;
  });
}

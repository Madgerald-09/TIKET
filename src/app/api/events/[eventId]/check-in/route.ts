import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { AuthorizationError, requireSystemAdministrator } from "@/lib/authorization";
import { prisma, withRlsTransaction } from "@/lib/prisma";
import { consumeRateLimit } from "@/lib/rate-limit";
import { ticketTokenDigest, verifyTicketToken } from "@/lib/ticket-crypto";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";

export const runtime = "nodejs";

const requestBody = z.object({ token: z.string().min(30).max(512) });

export async function POST(request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  const { eventId } = await params;
  const event = await prisma.event.findUnique({ where: { id: eventId }, select: { id: true, organizationId: true, status: true } });
  if (!event || event.organizationId !== PLATFORM_ORGANIZATION_ID) return Response.json({ status: "INVALID" }, { status: 404 });
  if (event.status === "CANCELLED") return Response.json({ status: "CANCELLED", message: "This event has been cancelled." }, { status: 409 });
  if (event.status !== "PUBLISHED") return Response.json({ status: "INVALID" }, { status: 409 });
  let scope;
  try {
    scope = await requireSystemAdministrator();
  } catch (error) {
    if (error instanceof AuthorizationError) return Response.json({ status: "UNAUTHORIZED" }, { status: error.message.startsWith("Sign in") ? 401 : 403 });
    throw error;
  }

  const limitOk = await withRlsTransaction(tx => consumeRateLimit(tx, `checkin:${scope.id}:${event.id}`, 120, 60));
  if (!limitOk) return Response.json({ status: "RATE_LIMITED", message: "Wait a minute before scanning more tickets." }, { status: 429 });

  const body = requestBody.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ status: "INVALID" }, { status: 400 });
  const token = body.data.token;
  const separator = token.lastIndexOf(".");
  if (separator <= 0) return Response.json({ status: "INVALID" });
  const ticketCode = token.slice(0, separator);
  if (!verifyTicketToken(token, ticketCode)) return Response.json({ status: "INVALID" });

  const candidate = await prisma.ticket.findFirst({ where: { ticketCode, qrTokenDigest: ticketTokenDigest(token), eventId }, include: { registration: { select: { status: true } }, event: { select: { name: true } }, participant: { select: { fullName: true } } } });
  if (!candidate) return Response.json({ status: "INVALID" });
  if (candidate.status === "CANCELLED" || candidate.status === "REFUNDED") return Response.json({ status: "CANCELLED" });
  if (candidate.registration.status !== "APPROVED") return Response.json({ status: "UNAPPROVED" });

  try {
    const checkedInAt = await withRlsTransaction(async tx => {
      await tx.$queryRaw`SELECT "id" FROM "Ticket" WHERE "id" = ${candidate.id} FOR UPDATE`;
      const prior = await tx.qRCheckIn.findUnique({ where: { ticketId: candidate.id }, select: { checkedInAt: true } });
      if (prior) throw new CheckInError("ALREADY_USED");
      const ticket = await tx.ticket.findUnique({ where: { id: candidate.id }, select: { status: true } });
      if (!ticket || ticket.status !== "ISSUED") throw new CheckInError(ticket?.status === "CANCELLED" || ticket?.status === "REFUNDED" ? "CANCELLED" : "UNAPPROVED");
      const row = await tx.qRCheckIn.create({ data: { organizationId: event.organizationId, eventId: event.id, ticketId: candidate.id, staffUserId: scope.id } });
      await tx.ticket.update({ where: { id: candidate.id }, data: { status: "CHECKED_IN" } });
      await tx.ticketStatusHistory.create({ data: { ticketId: candidate.id, actorId: scope.id, fromStatus: "ISSUED", toStatus: "CHECKED_IN", reason: "Entrance scan" } });
      await tx.auditLog.create({ data: { organizationId: event.organizationId, actorId: scope.id, action: "TICKET_CHECKED_IN", targetType: "Ticket", targetId: candidate.id, metadata: { eventId: event.id, ticketCode } } });
      return row.checkedInAt;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return Response.json({ status: "VALID", participant: candidate.participant.fullName, event: candidate.event.name, checkedInAt: checkedInAt.toISOString() });
  } catch (error) {
    if (error instanceof CheckInError) return Response.json({ status: error.code });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return Response.json({ status: "ALREADY_USED" });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return Response.json({ status: "RETRY", message: "Another scan was recorded at the same time. Scan again to confirm." });
    throw error;
  }
}

class CheckInError extends Error { constructor(readonly code: "ALREADY_USED" | "CANCELLED" | "UNAPPROVED") { super(code); } }

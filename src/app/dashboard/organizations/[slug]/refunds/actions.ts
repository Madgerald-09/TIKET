"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { requireOrganizationRole } from "@/lib/authorization";
import { prisma, withRlsTransaction } from "@/lib/prisma";

const schema = z.object({ refundId: z.cuid(), decision: z.enum(["APPROVED", "REJECTED", "COMPLETED"]), note: z.string().trim().max(1000).optional(), externalReference: z.string().trim().max(200).optional() });

export async function decideRefund(formData: FormData) {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return;
  const { refundId, decision, note, externalReference } = parsed.data;
  const refund = await prisma.refund.findUnique({ where: { id: refundId }, select: { organizationId: true, registration: { select: { reference: true } } } });
  if (!refund) return;
  const scope = await requireOrganizationRole(refund.organizationId, ["CHURCH_ADMIN"]);
  try {
    await withRlsTransaction(async tx => {
      const current = await tx.refund.findFirst({ where: { id: refundId, organizationId: refund.organizationId }, include: { registration: { include: { participants: { select: { ticket: { select: { id: true, status: true } } } } } } } });
      if (!current) return;
      const permitted = (current.status === "PENDING" && ["APPROVED", "REJECTED"].includes(decision)) || (current.status === "APPROVED" && decision === "COMPLETED" && Boolean(externalReference));
      if (!permitted) return;
      await tx.refund.update({ where: { id: current.id }, data: { status: decision, decisionNote: note || null, authorizedById: scope.userId, authorizedAt: decision === "APPROVED" || decision === "REJECTED" ? new Date() : current.authorizedAt, ...(decision === "REJECTED" || decision === "COMPLETED" ? { activeKey: null } : {}), ...(decision === "COMPLETED" ? { externalReference, completedAt: new Date() } : {}) } });
      await tx.refundHistory.create({ data: { refundId: current.id, actorId: scope.userId, fromStatus: current.status, toStatus: decision, note: [note, decision === "COMPLETED" ? `Externally completed: ${externalReference}` : ""].filter(Boolean).join("\n") || null } });
      if (decision === "COMPLETED") {
        for (const participant of current.registration.participants) {
          const ticket = participant.ticket;
          if (!ticket || !["ISSUED", "CHECKED_IN"].includes(ticket.status)) continue;
          await tx.ticket.update({ where: { id: ticket.id }, data: { status: "REFUNDED" } });
          await tx.ticketStatusHistory.create({ data: { ticketId: ticket.id, actorId: scope.userId, fromStatus: ticket.status, toStatus: "REFUNDED", reason: `External refund completed (${externalReference})` } });
        }
        await tx.registration.update({ where: { id: current.registrationId }, data: { status: "REFUNDED" } });
      }
      await tx.auditLog.create({ data: { actorId: scope.userId, organizationId: refund.organizationId, action: `REFUND_${decision}`, targetType: "Refund", targetId: current.id, metadata: { reference: current.registration.reference, note: note || null, externalReference: decision === "COMPLETED" ? externalReference : null } } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return;
    throw error;
  }
  revalidatePath(`/dashboard/organizations/${scope.organization.slug}/refunds`);
  revalidatePath(`/registrations/${refund.registration.reference}`);
}

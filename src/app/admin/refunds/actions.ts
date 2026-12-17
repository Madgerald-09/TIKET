"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { requireSystemAdministrator } from "@/lib/authorization";
import { withExplicitRlsTransaction } from "@/lib/prisma";
import { notifyRegistrationContact } from "@/lib/notifications";

const inputSchema = z.object({
  refundId: z.cuid(),
  decision: z.enum(["APPROVED", "MORE_INFO_REQUESTED", "REJECTED", "COMPLETED"]),
  note: z.string().trim().max(1000).optional(),
  externalReference: z.string().trim().max(200).optional(),
});

export async function decidePlatformRefund(formData: FormData): Promise<never> {
  const actor = await requireSystemAdministrator();
  const parsed = inputSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/admin/refunds?result=failed");
  const { refundId, decision, note, externalReference } = parsed.data;
  if (["MORE_INFO_REQUESTED", "REJECTED"].includes(decision) && !note) redirect("/admin/refunds?result=note-required");
  if (decision === "COMPLETED" && !externalReference) redirect("/admin/refunds?result=reference-required");

  try {
    await withExplicitRlsTransaction({ actorId: actor.id }, async tx => {
      const refund = await tx.refund.findUnique({ where: { id: refundId }, include: { registration: { include: { event: { select: { organizationId: true } } } } } });
      if (!refund || refund.organizationId !== refund.registration.event.organizationId) throw new Error("Refund not found");
      const allowed = decision === "COMPLETED" ? refund.status === "APPROVED" : ["PENDING", "MORE_INFO_REQUESTED"].includes(refund.status);
      if (!allowed) throw new Error("Refund already reviewed");
      const toStatus = decision;
      await tx.refund.update({ where: { id: refund.id }, data: {
        status: toStatus,
        authorizedById: actor.id,
        authorizedAt: new Date(),
        updatedAt: new Date(),
        decisionNote: note || null,
        ...(decision === "REJECTED" || decision === "COMPLETED" ? { activeKey: null } : {}),
        ...(decision === "COMPLETED" ? { completedAt: new Date(), externalReference } : {}),
      } });
      await tx.refundHistory.create({ data: { refundId, actorId: actor.id, fromStatus: refund.status, toStatus, note: note || (decision === "APPROVED" ? "Refund approved. Transfer must be completed externally." : null) } });
      await tx.auditLog.create({ data: { actorId: actor.id, organizationId: refund.organizationId, action: `REFUND_${decision}`, targetType: "Refund", targetId: refundId, metadata: { amount: Number(refund.amount), note: note || null, externalReference: externalReference || null } } });
      await notifyRegistrationContact(tx, refund.organizationId, refund.registrationId, refund.registration.contactEmail, {
        type: "REFUND_STATUS",
        title: decision === "APPROVED" ? "Refund approved" : decision === "REJECTED" ? "Refund request declined" : decision === "MORE_INFO_REQUESTED" ? "More refund information needed" : "Refund recorded as completed",
        body: decision === "APPROVED" ? "Your refund request was approved. The transfer will be completed outside TIKÉT." : decision === "REJECTED" ? `Your refund request was declined: ${note}` : decision === "MORE_INFO_REQUESTED" ? `A TIKÉT administrator needs more information: ${note}` : "Your refund transfer has been recorded as completed.",
        href: `/registrations/${refund.registration.reference}`,
        data: { refundId, registrationId: refund.registrationId },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    console.error("Platform refund decision failed", error instanceof Error ? error.name : "Unknown error");
    redirect("/admin/refunds?result=failed");
  }
  revalidatePath("/admin");
  revalidatePath("/admin/refunds");
  revalidatePath("/registrations/[reference]", "page");
  redirect("/admin/refunds?result=saved");
}

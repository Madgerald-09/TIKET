"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSystemAdministrator } from "@/lib/authorization";
import { prisma, withRlsTransaction } from "@/lib/prisma";

const reviewInput = z.object({
  organizationId: z.cuid(),
  decision: z.enum(["APPROVED", "REJECTED", "MORE_INFO_REQUESTED"]),
  reason: z.string().trim().max(1000).optional(),
});

export async function reviewOrganization(formData: FormData) {
  const actor = await requireSystemAdministrator();
  const parsed = reviewInput.safeParse(Object.fromEntries(formData));
  if (!parsed.success) throw new Error("Invalid organization review.");
  const { organizationId, decision, reason } = parsed.data;

  await withRlsTransaction(async tx => {
    const request = await tx.organizationVerification.findFirst({
      where: { organizationId, status: "PENDING" },
      orderBy: { submittedAt: "desc" },
      select: { id: true },
    });
    if (!request) throw new Error("There is no pending verification request for this organization.");
    const nextStatus = decision === "APPROVED" ? "VERIFIED" : decision === "REJECTED" ? "REJECTED" : "PENDING_VERIFICATION";

    await tx.organizationVerification.update({
      where: { id: request.id },
      data: { status: decision, reviewNote: reason || null, reviewedById: actor.id, reviewedAt: new Date() },
    });
    await tx.organization.update({
      where: { id: organizationId },
      data: { status: nextStatus, verifiedAt: decision === "APPROVED" ? new Date() : null },
    });
    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        organizationId,
        action: `ORGANIZATION_${decision}`,
        targetType: "OrganizationVerification",
        targetId: request.id,
        metadata: { reason: reason || null },
      },
    });
  });
  revalidatePath("/admin/organizations");
  revalidatePath("/dashboard");
}

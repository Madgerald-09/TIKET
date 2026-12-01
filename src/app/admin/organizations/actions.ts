"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSystemAdministrator } from "@/lib/authorization";
import { withRlsTransaction } from "@/lib/prisma";
import { organizationReviewInput } from "./review-input";

export async function reviewOrganization(formData: FormData) {
  const actor = await requireSystemAdministrator();
  const parsed = organizationReviewInput.safeParse(Object.fromEntries(formData));
  if (!parsed.success) throw new Error("Invalid organization review.");
  const { organizationId, verificationId, decision, reason } = parsed.data;

  const reviewed = await withRlsTransaction(async tx => {
    const request = await tx.organizationVerification.findFirst({
      where: { id: verificationId, organizationId, status: "PENDING" },
      select: { id: true },
    });
    if (!request) return false;
    const nextStatus = decision === "APPROVED" ? "VERIFIED" : decision === "REJECTED" ? "REJECTED" : "PENDING_VERIFICATION";
    const reviewedAt = new Date();
    const claimed = await tx.organizationVerification.updateMany({
      where: { id: request.id, status: "PENDING" },
      data: { status: decision, reviewNote: reason || null, reviewedById: actor.id, reviewedAt },
    });
    if (claimed.count !== 1) return false;

    await tx.organization.update({
      where: { id: organizationId },
      data: { status: nextStatus, verifiedAt: decision === "APPROVED" ? reviewedAt : null },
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
    return true;
  });
  revalidatePath("/admin/organizations");
  revalidatePath("/dashboard");
  if (!reviewed) redirect("/admin/organizations?notice=already-reviewed");
  redirect("/admin/organizations?notice=reviewed");
}

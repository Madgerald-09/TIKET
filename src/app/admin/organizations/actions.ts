"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSystemAdministrator } from "@/lib/authorization";
import { withRlsTransaction } from "@/lib/prisma";
import { createNotifications } from "@/lib/notifications";
import { organizationReviewInput } from "./review-input";

export async function reviewOrganization(formData: FormData) {
  const actor = await requireSystemAdministrator();
  const parsed = organizationReviewInput.safeParse(Object.fromEntries(formData));
  if (!parsed.success) throw new Error("Invalid organization review.");
  const { organizationId, verificationId, submittedAt, decision, reason } = parsed.data;

  const reviewed = await withRlsTransaction(async tx => {
    const nextStatus = decision === "APPROVED" ? "VERIFIED" : decision === "REJECTED" ? "REJECTED" : "PENDING_VERIFICATION";
    const reviewedAt = new Date();
    const claimed = await tx.organizationVerification.updateMany({
      where: { id: verificationId, organizationId, status: "PENDING", submittedAt },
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
        targetId: verificationId,
        metadata: { reason: reason || null },
      },
    });
    const applicants = await tx.organizationMember.findMany({
      where: { organizationId, role: "CHURCH_ADMIN", status: "ACTIVE" },
      select: { userId: true },
    });
    const infoRequested = decision === "MORE_INFO_REQUESTED";
    await createNotifications(tx, applicants.map(member => member.userId), {
      organizationId,
      type: infoRequested ? "ORGANIZATION_INFO_REQUESTED" : "ORGANIZATION_REVIEW",
      title: infoRequested
        ? "More information is needed"
        : decision === "APPROVED" ? "Organization approved" : "Organization application rejected",
      body: infoRequested
        ? `The administrator requested additional information: ${reason}`
        : decision === "APPROVED"
          ? "Your organization has been approved. You can now submit events for review."
          : `Your organization application was rejected: ${reason}`,
      href: "/dashboard",
      data: { organizationId, decision },
    });
    return true;
  });
  revalidatePath("/admin/organizations");
  revalidatePath("/dashboard");
  if (!reviewed) redirect("/admin/organizations?notice=already-reviewed");
  redirect("/admin/organizations?notice=reviewed");
}

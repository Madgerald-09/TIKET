"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { requireSystemAdministrator } from "@/lib/authorization";
import { withRlsTransaction } from "@/lib/prisma";
import { organizationReviewInput } from "./review-input";

export async function reviewOrganization(formData: FormData): Promise<void> {
  let actor: Awaited<ReturnType<typeof requireSystemAdministrator>>;
  try {
    actor = await requireSystemAdministrator();
  } catch {
    redirect("/login");
  }

  const parsed = organizationReviewInput.safeParse(Object.fromEntries(formData));
  if (!parsed.success) throw new Error("Invalid organization review decision.");
  const input = parsed.data;
  const reviewedAt = new Date();

  const saved = await withRlsTransaction(async tx => {
    await tx.$queryRaw`SELECT "id" FROM "OrganizationVerification" WHERE "id" = ${input.verificationId} FOR UPDATE`;
    const request = await tx.organizationVerification.findUnique({
      where: { id: input.verificationId },
      select: {
        id: true,
        organizationId: true,
        status: true,
        submittedAt: true,
        organization: { select: { name: true, slug: true } },
      },
    });

    if (
      !request ||
      request.organizationId !== input.organizationId ||
      request.status !== "PENDING" ||
      request.submittedAt.getTime() !== input.submittedAt.getTime()
    ) {
      return false;
    }

    await tx.organizationVerification.update({
      where: { id: request.id },
      data: {
        status: input.decision,
        reviewNote: input.reason || null,
        reviewedById: actor.id,
        reviewedAt,
      },
    });

    if (input.decision === "APPROVED" || input.decision === "REJECTED") {
      await tx.organization.update({
        where: { id: request.organizationId },
        data: {
          status: input.decision === "APPROVED" ? "VERIFIED" : "REJECTED",
          verifiedAt: input.decision === "APPROVED" ? reviewedAt : null,
        },
      });
    }

    const members = await tx.organizationMember.findMany({
      where: { organizationId: request.organizationId, role: "CHURCH_ADMIN", status: "ACTIVE" },
      select: { userId: true },
    });
    if (members.length) {
      const needsInfo = input.decision === "MORE_INFO_REQUESTED";
      const approved = input.decision === "APPROVED";
      const title = needsInfo ? "More organization information needed" : approved ? "Organization verified" : "Organization application update";
      const body = needsInfo
        ? `Please provide the requested information: ${input.reason}`
        : approved
          ? `${request.organization.name} has been verified and can now manage events.`
          : `The application for ${request.organization.name} was not approved: ${input.reason}`;
      await tx.notification.createMany({
        data: members.map(({ userId }) => ({
          userId,
          organizationId: request.organizationId,
          type: needsInfo ? "ORGANIZATION_INFO_REQUESTED" : "ORGANIZATION_REVIEW",
          title,
          body,
          data: { href: `/dashboard/organizations/${request.organization.slug}`, verificationId: request.id },
        })),
      });
    }

    await tx.auditLog.create({
      data: {
        organizationId: request.organizationId,
        actorId: actor.id,
        action: `ORGANIZATION_VERIFICATION_${input.decision}`,
        targetType: "OrganizationVerification",
        targetId: request.id,
        metadata: { organizationId: request.organizationId, reason: input.reason || null } as Prisma.InputJsonValue,
      },
    });

    return true;
  });

  revalidatePath("/admin/organizations");
  revalidatePath("/dashboard");
  if (saved) redirect("/admin/organizations?notice=reviewed");
  redirect("/admin/organizations?notice=already-reviewed");
}

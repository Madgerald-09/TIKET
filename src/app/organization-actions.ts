"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentSession } from "@/lib/authorization";
import { organizationIdInput } from "@/lib/organization-id";
import { withExplicitRlsTransaction } from "@/lib/prisma";
import { createNotifications, notifyPlatformAdministrators } from "@/lib/notifications";

const organizationApplication = z.object({
  name: z.string().trim().min(3).max(120),
  description: z.string().trim().max(2000).default(""),
  email: z.email().optional().or(z.literal("")),
  phone: z.string().trim().min(7).max(32),
  address: z.string().trim().min(3).max(240),
});

const organizationResponse = organizationApplication.extend({
  organizationId: organizationIdInput,
});

function slugify(value: string) {
  return value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
}

export async function submitOrganizationApplication(formData: FormData) {
  const session = await getCurrentSession();
  if (!session || session.user.banned) return { ok: false as const, message: "Sign in before submitting an organization." };
  if (!session.user.emailVerified) return { ok: false as const, message: "Verify your email address before submitting an organization." };

  const parsed = organizationApplication.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false as const, message: "Check the organization details and try again." };
  const input = parsed.data;
  const baseSlug = slugify(input.name);
  if (!baseSlug) return { ok: false as const, message: "Choose a valid organization name." };

  const actorId = session.user.id;
  if (!actorId) return { ok: false as const, message: "Your account session is incomplete. Sign in again and retry." };

  try {
  // Signup must never rely on a second session lookup. The transaction verifies
  // that PostgreSQL accepted the exact authenticated actor before it writes.
  const created = await withExplicitRlsTransaction({ actorId }, async tx => {
    let slug = baseSlug;
    let organizationId = "";
    let inserted = false;

    for (let attempt = 0; attempt < 5; attempt++) {
      organizationId = randomUUID();
      const result = await tx.organization.createMany({
        data: [{
          id: organizationId,
          name: input.name,
          slug,
          description: input.description,
          email: input.email || null,
          phone: input.phone,
          address: input.address,
          status: "PENDING_VERIFICATION",
        }],
        skipDuplicates: true,
      });

      if (result.count === 1) {
        inserted = true;
        break;
      }

      slug = `${baseSlug.slice(0, 63)}-${randomUUID().replaceAll("-", "").slice(0, 16)}`;
    }
    if (!inserted) throw new Error("Could not reserve a unique organization URL after several attempts.");

    await tx.organizationMember.create({ data: { organizationId, userId: session.user.id, role: "CHURCH_ADMIN", status: "ACTIVE" } });
    await tx.organizationVerification.create({ data: { organizationId, submittedData: input, documentKeys: [] } });
    await tx.auditLog.create({
      data: {
        organizationId,
        actorId: session.user.id,
        action: "ORGANIZATION_SUBMITTED",
        targetType: "Organization",
        targetId: organizationId,
        metadata: { submittedName: input.name },
      },
    });
    await createNotifications(tx, [actorId], {
      organizationId,
      type: "ORGANIZATION_APPLICATION",
      title: "Organization application submitted",
      body: "Your application is now waiting for administrator review.",
      href: "/dashboard",
      data: { organizationId },
    });
    await notifyPlatformAdministrators(tx, organizationId, {
      type: "ORGANIZATION_APPLICATION",
      title: "Organization application needs review",
      body: `${input.name} has submitted an organization application.`,
      href: "/admin/organizations",
      data: { organizationId },
    });
    return { id: organizationId, name: input.name, slug };
  });

  return { ok: true as const, organization: created };
  } catch (error) {
    console.error("Organization application submission failed", error);
    return { ok: false as const, message: "We could not submit your organization. Please try again in a moment." };
  }
}

export async function respondToOrganizationInfo(formData: FormData) {
  const session = await getCurrentSession();
  if (!session || session.user.banned) redirect("/login");
  if (!session.user.emailVerified) redirect("/login?verify=1");

  const parsed = organizationResponse.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/dashboard?organization=invalid");
  const { organizationId, ...input } = parsed.data;
  const submittedData = { ...input, email: input.email ?? "" };

  const result = await withExplicitRlsTransaction({ actorId: session.user.id }, async tx => {
    const membership = await tx.organizationMember.findFirst({
      where: { organizationId, userId: session.user.id, role: "CHURCH_ADMIN", status: "ACTIVE" },
      select: { organization: { select: { slug: true } } },
    });
    if (!membership) return { status: "not-authorized" as const };

    const request = await tx.organizationVerification.findFirst({
      where: { organizationId, status: "MORE_INFO_REQUESTED" },
      orderBy: { submittedAt: "desc" },
      select: { id: true },
    });
    if (!request) return { status: "not-requested" as const };

    const submittedAt = new Date();
    const updatedRequest = await tx.organizationVerification.updateMany({
      where: { id: request.id, status: "MORE_INFO_REQUESTED" },
      data: {
        status: "PENDING",
        submittedData,
        submittedAt,
        reviewedById: null,
        reviewedAt: null,
      },
    });
    if (updatedRequest.count !== 1) return { status: "not-requested" as const };

    await tx.organization.update({
      where: { id: organizationId },
      data: {
        name: input.name,
        description: input.description,
        email: input.email || null,
        phone: input.phone,
        address: input.address,
        status: "PENDING_VERIFICATION",
        verifiedAt: null,
      },
    });
    await tx.auditLog.create({
      data: {
        organizationId,
        actorId: session.user.id,
        action: "ORGANIZATION_INFO_SUBMITTED",
        targetType: "OrganizationVerification",
        targetId: request.id,
        metadata: { submittedFields: ["name", "description", "email", "phone", "address"] },
      },
    });
    await createNotifications(tx, [session.user.id], {
      organizationId,
      type: "ORGANIZATION_RESPONSE",
      title: "Organization information resubmitted",
      body: "Your updated details were sent to the administrator and the application is back in review.",
      href: "/dashboard",
      data: { organizationId },
    });
    await notifyPlatformAdministrators(tx, organizationId, {
      type: "ORGANIZATION_RESPONSE",
      title: "Organization application resubmitted",
      body: `${input.name} has responded to the request for more information.`,
      href: "/admin/organizations",
      data: { organizationId },
    });
    return { status: "submitted" as const, slug: membership.organization.slug };
  });

  if (result.status === "not-authorized") redirect("/dashboard?organization=not-authorized");
  if (result.status === "not-requested") redirect("/dashboard?organization=not-requested");

  revalidatePath("/dashboard");
  revalidatePath("/admin/organizations");
  revalidatePath(`/dashboard/organizations/${result.slug}`);
  redirect("/dashboard?organization=updated");
}

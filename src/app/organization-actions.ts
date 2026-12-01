"use server";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getCurrentSession } from "@/lib/authorization";
import { withExplicitRlsTransaction } from "@/lib/prisma";

const organizationApplication = z.object({
  name: z.string().trim().min(3).max(120),
  description: z.string().trim().max(2000).default(""),
  email: z.email().optional().or(z.literal("")),
  phone: z.string().trim().min(7).max(32),
  address: z.string().trim().min(3).max(240),
});

function slugify(value: string) {
  return value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
}

export async function submitOrganizationApplication(formData: FormData) {
  const session = await getCurrentSession();
  if (!session || session.user.banned) return { ok: false as const, message: "Sign in before submitting an organization." };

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
    return { id: organizationId, name: input.name, slug };
  });

  return { ok: true as const, organization: created };
  } catch (error) {
    console.error("Organization application submission failed", error);
    return { ok: false as const, message: "We could not submit your organization. Please try again in a moment." };
  }
}

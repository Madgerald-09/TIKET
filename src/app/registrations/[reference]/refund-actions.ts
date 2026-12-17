"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { getCurrentSession } from "@/lib/authorization";
import { withDatabaseContext, withRlsTransaction } from "@/lib/prisma";
import { consumeRateLimit } from "@/lib/rate-limit";
import { createNotifications, notifyPlatformAdministrators } from "@/lib/notifications";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";

const requestSchema = z.object({ reference: z.string().min(12).max(80), reason: z.string().trim().min(10).max(1000) });

// The high-entropy registration reference is the participant's bearer credential.
export async function requestRefund(formData: FormData) {
  const parsed = requestSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false, message: "Explain the refund reason in 10 to 1,000 characters." };
  const { reference, reason } = parsed.data;
  const session = await getCurrentSession();
  return withDatabaseContext({ registrationReference: reference }, async () => {
  try {
    const outcome = await withRlsTransaction(async tx => {
    if (!await consumeRateLimit(tx, `refund-request:${reference}`, 3, 3600)) return "rate_limited" as const;
    const registration = await tx.registration.findUnique({
      where: { reference },
      include: { event: { select: { organizationId: true } }, payments: { where: { status: "APPROVED" }, orderBy: { submittedAt: "desc" }, take: 1 } },
    });
    if (!registration || registration.event.organizationId !== PLATFORM_ORGANIZATION_ID || registration.status !== "APPROVED" || registration.payments.length === 0) return "ineligible" as const;
    const existing = await tx.refund.findFirst({ where: { registrationId: registration.id, status: { in: ["PENDING", "MORE_INFO_REQUESTED", "APPROVED"] } }, orderBy: { requestedAt: "desc" } });
    if (existing && existing.status !== "MORE_INFO_REQUESTED") return "duplicate" as const;
    const refund = existing ? await tx.refund.update({ where: { id: existing.id }, data: {
      reason: `${existing.reason}\n\nAttendee response: ${reason}`,
      status: "PENDING",
      decisionNote: null,
      updatedAt: new Date(),
    } }) : await tx.refund.create({ data: {
      organizationId: registration.organizationId,
      registrationId: registration.id,
      paymentId: registration.payments[0].id,
      amount: registration.expectedAmount,
      reason,
      activeKey: `${registration.id}:active`,
    } });
    await tx.refundHistory.create({ data: { refundId: refund.id, fromStatus: existing?.status ?? null, toStatus: "PENDING", note: existing ? "Attendee supplied the requested additional information." : "Participant submitted a refund request." } });
    await tx.auditLog.create({ data: { organizationId: registration.organizationId, action: "REFUND_REQUESTED", targetType: "Refund", targetId: refund.id } });
    await notifyPlatformAdministrators(tx, registration.organizationId, {
      type: "REFUND_STATUS",
      title: "Refund request needs review",
      body: `A refund was requested for registration ${registration.reference}.`,
      href: "/admin/refunds",
      data: { reference: registration.reference, refundId: refund.id },
    });
    if (session && !session.user.banned && session.user.emailVerified && registration.contactEmail
      && session.user.email.toLowerCase() === registration.contactEmail.toLowerCase()) {
      await createNotifications(tx, [session.user.id], {
        organizationId: registration.organizationId,
        type: "REFUND_STATUS",
        title: "Refund request submitted",
        body: "Your refund request was sent to TIKÉT administrators for review.",
        href: `/registrations/${registration.reference}`,
        data: { reference: registration.reference, refundId: refund.id, registrationId: registration.id },
      });
    }
    return "ok" as const;
  });
    if (outcome === "ok") revalidatePath(`/registrations/${reference}`);
    if (outcome === "rate_limited") return { ok: false, message: "Too many refund requests. Try again later." };
    if (outcome === "ineligible") return { ok: false, message: "This registration is not eligible for a refund request." };
    if (outcome === "duplicate") return { ok: false, message: "A refund request is already open for this registration." };
    return { ok: true, message: "Your request has been sent to TIKÉT administrators." };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { ok: false, message: "A refund request is already open for this registration." };
    throw error;
  }
  });
}

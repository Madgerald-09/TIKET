"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { getCurrentSession } from "@/lib/authorization";
import { prisma, withDatabaseContext, withRlsTransaction } from "@/lib/prisma";
import { deletePrivateObject, storePaymentProof } from "@/lib/storage";
import { consumeRateLimit } from "@/lib/rate-limit";
import { createNotifications, notifyPlatformAdministrators } from "@/lib/notifications";
import { snapshotPaymentDestination } from "@/lib/event-checkout";

const inputSchema = z.object({
  reference: z.string().regex(/^TK-\d{4}-[A-F0-9]{24}$/),
  payerName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(32),
  methodId: z.cuid(),
  amount: z.coerce.number().finite().positive(),
  transactionReference: z.string().trim().min(1).max(120),
  paidAt: z.iso.date().optional().or(z.literal("")),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
});

export async function submitPaymentProof(formData: FormData) {
  const parsed = inputSchema.safeParse(Object.fromEntries(formData));
  const proof = formData.get("proof");
  if (!parsed.success || !(proof instanceof File) || !proof.size) return { ok: false as const, message: "Complete all required fields and attach a receipt." };
  const input = parsed.data;
  const session = await getCurrentSession();
  return withDatabaseContext({ registrationReference: input.reference }, async () => {
  const normalizedPhone = input.phone.replace(/[\s()-]/g, "");
  let stored: Awaited<ReturnType<typeof storePaymentProof>> | undefined;

  try {
    const registration = await prisma.registration.findUnique({
      where: { reference: input.reference },
      include: { event: { select: { registrationDeadline: true, paymentMode: true, currency: true } } },
    });
    if (!registration || registration.contactPhone !== normalizedPhone) return { ok: false as const, message: "The reference and phone number do not match." };
    if (registration.event.paymentMode !== "PAID") return { ok: false as const, message: "This free event does not accept payments." };
    if (!["AWAITING_PAYMENT", "PAYMENT_PENDING"].includes(registration.status)) return { ok: false as const, message: "This registration can no longer accept payment proof." };
    if (registration.event.registrationDeadline <= new Date()) return { ok: false as const, message: "The event registration deadline has passed." };
    if (registration.reservationExpiresAt && registration.reservationExpiresAt <= new Date()) return { ok: false as const, message: "Your payment reservation expired. Contact TIKÉT support." };
    if (Number(registration.expectedAmount) !== input.amount) return { ok: false as const, message: `The amount must match the required total of ${registration.event.currency} ${Number(registration.expectedAmount).toLocaleString()}.` };
    const method = await prisma.paymentMethod.findFirst({ where: { id: input.methodId, eventId: registration.eventId } });
    if (!method || registration.paymentMethodId !== method.id) return { ok: false as const, message: "That payment method does not match this booking." };
    const destinationSnapshot = registration.paymentDestinationSnapshot ?? snapshotPaymentDestination(method);
    if (!method) return { ok: false as const, message: "That payment method is not available." };

    const rateLimited = await withRlsTransaction(async tx => !await consumeRateLimit(tx, `payment-proof:${registration.id}`, 5, 3600));
    if (rateLimited) return { ok: false as const, message: "Too many receipt submissions. Try again later." };

    stored = await storePaymentProof(proof);
    await withRlsTransaction(async tx => {
      await tx.$queryRaw`SELECT "id" FROM "Registration" WHERE "id" = ${registration.id} FOR UPDATE`;
      const current = await tx.registration.findUnique({ where: { id: registration.id }, select: { status: true, expectedAmount: true, reservationExpiresAt: true } });
      if (!current || !["AWAITING_PAYMENT", "PAYMENT_PENDING"].includes(current.status)) throw new Error("Registration status changed before submission.");
      if (registration.event.registrationDeadline <= new Date()) throw new Error("The event registration deadline has passed.");
      if (current.reservationExpiresAt && current.reservationExpiresAt <= new Date()) throw new Error("Your payment reservation expired. Contact TIKÉT support.");
      if (Number(current.expectedAmount) !== input.amount) throw new Error("Submitted amount does not match registration total.");
      const latestPayment = await tx.payment.findFirst({ where: { registrationId: registration.id }, orderBy: { submittedAt: "desc" }, select: { status: true } });
      if (latestPayment && latestPayment.status !== "MORE_INFO_REQUESTED") throw new Error("A payment proof is already awaiting review or has been decided.");
      const payment = await tx.payment.create({
        data: {
          organizationId: registration.organizationId,
          registrationId: registration.id,
          paymentMethodId: method.id,
          destinationSnapshot: destinationSnapshot as never,
          participantName: registration.contactName,
          payerName: input.payerName,
          phone: normalizedPhone,
          amount: input.amount,
          transactionReference: input.transactionReference || null,
          paidAt: input.paidAt ? new Date(`${input.paidAt}T12:00:00.000Z`) : null,
          notes: input.notes || null,
          status: "PENDING",
          proofs: { create: stored },
        },
        select: { id: true },
      });
      await tx.registration.update({ where: { id: registration.id }, data: { status: "PAYMENT_PENDING", reservationExpiresAt: null } });
      await tx.auditLog.create({ data: { organizationId: registration.organizationId, action: "PAYMENT_PROOF_SUBMITTED", targetType: "Payment", targetId: payment.id, metadata: { registrationId: registration.id, amount: input.amount, status: "PENDING" } } });
      await notifyPlatformAdministrators(tx, registration.organizationId, {
        type: "PAYMENT_PROOF",
        title: "Payment proof needs review",
        body: `A payment receipt was submitted for registration ${registration.reference}.`,
        href: "/admin/payments",
        data: { reference: registration.reference },
      });
      const ownerNotificationId = registration.userId && session?.user.id === registration.userId
        ? registration.userId
        : session && !session.user.banned && session.user.emailVerified && registration.contactEmail
          && session.user.email.toLowerCase() === registration.contactEmail.toLowerCase()
          ? session.user.id
          : null;
      if (ownerNotificationId) {
        await createNotifications(tx, [ownerNotificationId], {
          organizationId: registration.organizationId,
          type: "PAYMENT_PROOF",
          title: "Payment proof submitted",
          body: "Your receipt is waiting for administrator review.",
          href: `/registrations/${registration.reference}`,
          data: { reference: registration.reference, registrationId: registration.id },
        });
      }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    revalidatePath(`/registrations/${input.reference}`);
    return { ok: true as const };
  } catch (error) {
    if (stored) await deletePrivateObject(stored.objectKey).catch(() => undefined);
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { ok: false as const, message: "That transaction reference has already been submitted." };
    if (error instanceof Error && /changed before submission|does not match registration total|registration deadline has passed|reservation expired/.test(error.message)) return { ok: false as const, message: error.message };
    if (error instanceof Error && /10 MB|valid JPG|storage is not configured/.test(error.message)) return { ok: false as const, message: error.message };
    throw error;
  }
  });
}

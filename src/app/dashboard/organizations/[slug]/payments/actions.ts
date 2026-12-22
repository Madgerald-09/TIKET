"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { requireOrganizationRole, requireSystemAdministrator } from "@/lib/authorization";
import { prisma, withExplicitRlsTransaction } from "@/lib/prisma";
import { createTicketToken, issueTicket } from "@/lib/tickets";
import { notifyRegistrationContact } from "@/lib/notifications";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";
import { sendTicketDeliveryNotice } from "@/lib/ticket-delivery";
import type { TicketPdfData } from "@/lib/ticket-pdf";
import { getPaymentReviewBlock, registrationStatusForPaymentDecision, shouldIssueTicketsForPaymentDecision } from "@/lib/payment-review";

const decisionSchema = z.object({
  paymentId: z.cuid(),
  decision: z.enum(["APPROVED", "REJECTED", "MORE_INFO_REQUESTED"]),
  note: z.string().trim().max(1000).optional(),
  scope: z.enum(["platform", "organization"]).default("organization"),
});

type ReviewResult = "approved" | "rejected" | "more-info" | "already-reviewed" | "amount-mismatch" | "note-required" | "concurrent" | "failed" | "not-found";

export async function decidePayment(formData: FormData): Promise<never> {
  const parsed = decisionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/admin/payments?result=failed");
  const { paymentId, decision, note, scope: reviewScope } = parsed.data;

  const payment = await prisma.payment.findUnique({ where: { id: paymentId }, select: { organizationId: true, registrationId: true } });
  if (!payment) redirect("/admin/payments?result=not-found");

  let actorId: string;
  let returnPath: string;
  if (reviewScope === "platform") {
    const actor = await requireSystemAdministrator();
    if (payment.organizationId !== PLATFORM_ORGANIZATION_ID) redirect("/admin/payments?result=not-found");
    actorId = actor.id;
    returnPath = "/admin/payments";
  } else {
    const access = await requireOrganizationRole(payment.organizationId, ["CHURCH_ADMIN", "PAYMENT_VERIFIER"]);
    actorId = access.userId;
    returnPath = `/dashboard/organizations/${encodeURIComponent(access.organization.slug)}/payments`;
  }

  let result: ReviewResult;
  let deliveryDetails: { email: string | null; reference: string; eventName: string; eventDate: Date; delivery: string; tickets: Array<TicketPdfData & { token: string }> } | undefined;
  try {
    result = await withExplicitRlsTransaction({ actorId }, async tx => {
      await tx.$queryRaw`SELECT "id" FROM "Registration" WHERE "id" = ${payment.registrationId} FOR UPDATE`;
      const current = await tx.payment.findUnique({ where: { id: paymentId }, include: { registration: { include: { event: { select: { name: true, startsAt: true, location: true } }, participants: { include: { ticketCategory: { select: { name: true } } } } } }, clarifications: { orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } } } });
      if (!current) return "already-reviewed";
      const blocked = getPaymentReviewBlock({
        status: current.status,
        reviewedAt: current.reviewedAt,
        latestClarificationAt: current.clarifications[0]?.createdAt ?? null,
        decision,
        amountMatches: Number(current.amount) === Number(current.registration.expectedAmount),
        note,
      });
      if (blocked) return blocked;

      const nextRegistrationStatus = registrationStatusForPaymentDecision(decision);
      await tx.payment.update({ where: { id: paymentId }, data: { status: decision, verifierId: actorId, verificationNote: note || null, reviewedAt: new Date() } });
      await tx.paymentVerificationDecision.create({ data: { paymentId, actorId, decision, note: note || null } });
      await tx.registration.update({ where: { id: current.registrationId }, data: { status: nextRegistrationStatus, reservationExpiresAt: null } });

      if (shouldIssueTicketsForPaymentDecision(decision)) {
        const tickets: Array<TicketPdfData & { token: string }> = [];
        for (const participant of current.registration.participants) {
          const ticket = await issueTicket(tx, { organizationId: current.organizationId, eventId: current.registration.eventId, registrationId: current.registrationId, participantId: participant.id, ticketCategoryId: participant.ticketCategoryId });
          tickets.push({
            ticketCode: ticket.ticketCode,
            status: ticket.status,
            participantName: participant.fullName,
            ticketCategoryName: participant.ticketCategory.name,
            eventName: current.registration.event.name,
            eventDate: current.registration.event.startsAt,
            location: current.registration.event.location,
            token: createTicketToken(ticket.ticketCode),
          });
        }
        deliveryDetails = { email: current.registration.contactEmail, reference: current.registration.reference, eventName: current.registration.event.name, eventDate: current.registration.event.startsAt, delivery: current.registration.ticketDelivery, tickets };
      }

      // Reviewers may append audit records but the audit read policy is limited
      // to organization admins and platform admins. Do not use Prisma create()
      // here because its RETURNING clause would require broader read access.
      await tx.$executeRaw`INSERT INTO "AuditLog" ("id", "actorId", "organizationId", "action", "targetType", "targetId", "metadata") VALUES (${randomUUID()}, ${actorId}, ${current.organizationId}, ${`PAYMENT_${decision}`}, 'Payment', ${paymentId}, ${JSON.stringify({ registrationId: current.registrationId, amount: Number(current.amount), note: note || null })}::jsonb)`;
      const notificationType = decision === "APPROVED" ? "PAYMENT_APPROVED" : decision === "REJECTED" ? "PAYMENT_REJECTED" : "MORE_INFO";
      await notifyRegistrationContact(tx, current.organizationId, current.registrationId, current.registration.contactEmail, {
        type: notificationType,
        title: decision === "APPROVED" ? "Payment approved" : decision === "REJECTED" ? "Payment rejected" : "More payment information needed",
        body: decision === "APPROVED"
          ? "Your payment was approved and your tickets are ready."
          : decision === "REJECTED"
            ? `Your payment was rejected: ${note}`
            : `A TIKÉT administrator needs more information about your payment: ${note}`,
        href: `/registrations/${current.registration.reference}`,
        data: { reference: current.registration.reference, paymentId },
      });
      if (decision === "APPROVED") {
        await notifyRegistrationContact(tx, current.organizationId, current.registrationId, current.registration.contactEmail, {
          type: "TICKET",
          title: "Your tickets are ready",
          body: `Tickets for registration ${current.registration.reference} have been issued.`,
          href: `/registrations/${current.registration.reference}`,
          data: { reference: current.registration.reference },
        });
      }
      return decision === "APPROVED" ? "approved" : decision === "REJECTED" ? "rejected" : "more-info";
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") result = "concurrent";
    else {
      console.error("Payment review transaction failed", error instanceof Error ? error.name : "Unknown error");
      result = "failed";
    }
  }

  let delivery: "email-sent" | "unavailable" | undefined;
  if (result === "approved" && deliveryDetails) delivery = await sendTicketDeliveryNotice(deliveryDetails);

  revalidatePath(returnPath);
  revalidatePath("/admin");
  revalidatePath("/admin/payments");
  revalidatePath("/dashboard/organizations");
  const query = new URLSearchParams({ result });
  if (delivery) query.set("delivery", delivery);
  redirect(`${returnPath}?${query.toString()}`);
}

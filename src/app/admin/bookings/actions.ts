"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireSystemAdministrator } from "@/lib/authorization";
import { prisma, withRlsTransaction } from "@/lib/prisma";
import { createTicketToken } from "@/lib/tickets";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";
import { sendTicketDeliveryNotice } from "@/lib/ticket-delivery";

export async function resendApprovedTicketEmail(formData: FormData): Promise<never> {
  let actor;
  try {
    actor = await requireSystemAdministrator();
  } catch {
    redirect("/admin/login");
  }

  const parsed = z.object({ registrationId: z.cuid() }).safeParse({ registrationId: formData.get("registrationId") });
  if (!parsed.success) redirect("/admin/bookings?delivery=unavailable");

  const registration = await prisma.registration.findFirst({
    where: { id: parsed.data.registrationId, organizationId: PLATFORM_ORGANIZATION_ID, status: "APPROVED" },
    include: {
      event: { select: { name: true, startsAt: true, location: true } },
      participants: { include: { ticketCategory: { select: { name: true } }, ticket: { select: { ticketCode: true, status: true } } } },
    },
  });
  if (!registration) redirect("/admin/bookings?delivery=unavailable");

  const tickets = registration.participants.flatMap(participant => {
    const ticket = participant.ticket;
    if (!ticket || !["ISSUED", "CHECKED_IN"].includes(ticket.status)) return [];
    return [{
      ticketCode: ticket.ticketCode,
      status: ticket.status,
      participantName: participant.fullName,
      ticketCategoryName: participant.ticketCategory.name,
      eventName: registration.event.name,
      eventDate: registration.event.startsAt,
      location: registration.event.location,
      token: createTicketToken(ticket.ticketCode),
    }];
  });

  const sent = registration.contactEmail && tickets.length === registration.participants.length
    ? await sendTicketDeliveryNotice({
      email: registration.contactEmail,
      reference: registration.reference,
      eventName: registration.event.name,
      eventDate: registration.event.startsAt,
      delivery: registration.ticketDelivery,
      tickets,
    }) === "email-sent"
    : false;

  await withRlsTransaction(tx => tx.auditLog.create({
    data: {
      actorId: actor.id,
      organizationId: registration.organizationId,
      action: sent ? "TICKET_EMAIL_RESENT" : "TICKET_EMAIL_RESEND_FAILED",
      targetType: "Registration",
      targetId: registration.id,
      metadata: { emailConfigured: Boolean(registration.contactEmail), ticketCount: tickets.length },
    },
  }));

  redirect(`/admin/bookings?delivery=${sent ? "sent" : "unavailable"}`);
}

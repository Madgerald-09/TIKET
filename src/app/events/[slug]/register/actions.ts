"use server";

import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { getCurrentSession } from "@/lib/authorization";
import { withDatabaseContext, withExplicitRlsTransaction, withRlsTransaction } from "@/lib/prisma";
import { issueTicket } from "@/lib/tickets";
import { canReserveCapacity } from "@/lib/capacity";
import { randomBytes } from "node:crypto";
import { createNotifications, notifyPlatformAdministrators } from "@/lib/notifications";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";
import { calculateEventCheckout, snapshotPaymentDestination } from "@/lib/event-checkout";

const schema = z.object({
  eventSlug: z.string().min(1).max(100),
  ticketCategoryId: z.cuid(),
  contactName: z.string().trim().min(2).max(120),
  phone: z.string().trim().min(7).max(32),
  email: z.email().optional().or(z.literal("")),
  ticketDelivery: z.enum(["EMAIL", "TELEGRAM", "WHATSAPP", "PHYSICAL", "OTHER"]),
  ticketDeliveryContact: z.string().trim().max(254).optional().or(z.literal("")),
  participantNames: z.array(z.string().trim().min(2).max(120)).min(1).max(10),
  idempotencyKey: z.uuid(),
});

const liveStatuses = ["AWAITING_PAYMENT", "PAYMENT_PENDING", "APPROVED"] as const;

export async function submitEventRegistration(formData: FormData) {
  const parsed = schema.safeParse({
    eventSlug: formData.get("eventSlug"),
    ticketCategoryId: formData.get("ticketCategoryId"),
    contactName: formData.get("contactName"),
    phone: formData.get("phone"),
    email: formData.get("email") || "",
    ticketDelivery: formData.get("ticketDelivery") || "EMAIL",
    ticketDeliveryContact: formData.get("ticketDeliveryContact") || "",
    participantNames: formData.getAll("participantName"),
    idempotencyKey: formData.get("idempotencyKey"),
  });
  if (!parsed.success) return { ok: false as const, message: "Check the registration details and try again." };
  const input = parsed.data;
  if (input.ticketDelivery === "EMAIL" && !input.email) return { ok: false as const, message: "Enter an email address to receive your tickets, or choose another delivery method." };
  if (["TELEGRAM", "WHATSAPP", "OTHER"].includes(input.ticketDelivery) && !input.ticketDeliveryContact) return { ok: false as const, message: "Enter the Telegram handle, WhatsApp number, or other delivery contact." };
  const normalizedPhone = input.phone.replace(/[\s()-]/g, "");
  const session = await getCurrentSession();
  const ownerUserId = session && !session.user.banned && session.user.emailVerified ? session.user.id : undefined;

  try {
    const result = await withExplicitRlsTransaction({ actorId: ownerUserId, idempotencyKey: input.idempotencyKey }, async tx => {
      const event = await tx.event.findFirst({
        where: { slug: input.eventSlug, status: "PUBLISHED", organizationId: PLATFORM_ORGANIZATION_ID, archivedAt: null },
      });
      if (!event) throw new RegistrationError("This event is no longer accepting registrations.");
      const requestTime = new Date();
      if (event.registrationDeadline <= requestTime) throw new RegistrationError("The registration deadline has passed.");
      if (event.registrationOpensAt && event.registrationOpensAt > requestTime) throw new RegistrationError("Registration has not opened yet.");

      const existing = await tx.registration.findFirst({ where: { eventId: event.id, idempotencyKey: input.idempotencyKey }, select: { reference: true, status: true } });
      if (existing) return { reference: existing.reference, status: existing.status, free: existing.status === "APPROVED" };

      // Serialize admissions for this event so concurrent requests cannot oversell capacity.
      await tx.$queryRaw`SELECT "id" FROM "Event" WHERE "id" = ${event.id} FOR UPDATE`;
      const category = await tx.ticketCategory.findFirst({ where: { id: input.ticketCategoryId, eventId: event.id, active: true } });
      if (!category) throw new RegistrationError("That ticket category is no longer available.");
      const now = new Date();
      if ((category.salesStartAt && category.salesStartAt > now) || (category.salesEndAt && category.salesEndAt <= now)) throw new RegistrationError("Sales for that ticket category are closed.");

      const activeRegistrationWhere: Prisma.RegistrationWhereInput = {
        eventId: event.id,
        status: { in: [...liveStatuses] },
        OR: [{ status: { in: ["APPROVED", "PAYMENT_PENDING"] } }, { status: "AWAITING_PAYMENT", reservationExpiresAt: { gt: now } }],
      };
      const categorySold = await tx.registrationParticipant.count({ where: { ticketCategoryId: category.id, registration: activeRegistrationWhere } });
      const eventSold = await tx.registrationParticipant.count({ where: { registration: activeRegistrationWhere } });
      if (!canReserveCapacity({ eventCapacity: event.capacity, eventSold, categoryCapacity: category.capacity, categorySold, quantity: input.participantNames.length })) {
        return { soldOut: true as const };
      }

      const reference = `TK-${new Date().getFullYear()}-${randomBytes(12).toString("hex").toUpperCase()}`;
      let checkout: ReturnType<typeof calculateEventCheckout>;
      try { checkout = calculateEventCheckout({ unitPrice: Number(category.price), quantity: input.participantNames.length }); }
      catch (error) { throw new RegistrationError(error instanceof Error ? error.message : "Invalid ticket price or quantity."); }
      const { amount, free } = checkout;
      if (input.participantNames.length > event.maxTicketsPerUser) throw new RegistrationError(`You can book up to ${event.maxTicketsPerUser} tickets in one booking.`);
      const paymentMethod = free ? null : await tx.paymentMethod.findFirst({ where: { eventId: event.id, active: true }, orderBy: { createdAt: "asc" } });
      if (!free && !paymentMethod) throw new RegistrationError("This paid event has no active payment method yet.");
      const destinationSnapshot = paymentMethod ? snapshotPaymentDestination(paymentMethod) : undefined;
      const registration = await tx.registration.create({
        data: {
          organizationId: event.organizationId,
          ...(ownerUserId ? { userId: ownerUserId } : {}),
          eventId: event.id,
          reference,
          contactName: input.contactName,
          contactPhone: normalizedPhone,
          contactEmail: input.email || null,
          ticketDelivery: input.ticketDelivery,
          ticketDeliveryContact: input.ticketDeliveryContact || null,
          status: free ? "APPROVED" : "AWAITING_PAYMENT",
          expectedAmount: amount,
          paymentMethodId: paymentMethod?.id ?? null,
          paymentDestinationSnapshot: destinationSnapshot,
          reservationExpiresAt: free ? null : new Date(Date.now() + 24 * 60 * 60 * 1000),
          idempotencyKey: input.idempotencyKey,
          participants: { create: input.participantNames.map(fullName => ({ fullName, ticketCategoryId: category.id })) },
        },
        include: { participants: true },
      });

      await tx.auditLog.create({ data: { organizationId: event.organizationId, action: "REGISTRATION_SUBMITTED", targetType: "Registration", targetId: registration.id, metadata: { reference, quantity: registration.participants.length, status: registration.status } } });
      if (!free) await notifyPlatformAdministrators(tx, event.organizationId, {
        type: "REGISTRATION",
        title: "New event registration",
        body: `${input.contactName} registered ${registration.participants.length} participant${registration.participants.length === 1 ? "" : "s"} for ${event.name}.`,
        href: "/admin/payments",
        data: { reference, eventSlug: event.slug, registrationId: registration.id },
      });
      if (ownerUserId) await createNotifications(tx, [ownerUserId], {
        organizationId: event.organizationId,
        type: free ? "TICKET" : "REGISTRATION",
        title: free ? "Your event tickets are ready" : "Registration received",
        body: free
          ? `Your registration for ${event.name} is confirmed and your tickets are ready.`
          : `Your registration for ${event.name} is received. Submit payment proof to complete your booking.`,
        href: `/registrations/${reference}`,
        data: { reference, eventSlug: event.slug, registrationId: registration.id },
      });
      if (free) {
        for (const participant of registration.participants) {
          await issueTicket(tx, { organizationId: event.organizationId, eventId: event.id, registrationId: registration.id, participantId: participant.id, ticketCategoryId: category.id });
        }
      }
      return { reference, status: registration.status, free };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 10000, timeout: 15000 });

    if ("soldOut" in result) return { ok: false as const, soldOut: true as const, message: "This ticket category is sold out. You can join the waitlist." };
    return { ok: true as const, ...result };
  } catch (error) {
    if (error instanceof RegistrationError) return { ok: false as const, message: error.message };
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return { ok: false as const, message: "Many people are registering at once. Please submit again." };
    throw error;
  }
}

export async function joinEventWaitlist(formData: FormData) {
  const values = z.object({ eventSlug: z.string().min(1), categoryId: z.cuid(), name: z.string().trim().min(2).max(120), phone: z.string().trim().min(7).max(32), email: z.email().optional().or(z.literal("")), quantity: z.coerce.number().int().min(1).max(10) }).safeParse(Object.fromEntries(formData));
  if (!values.success) return { ok: false as const, message: "Check your contact details." };
  const input = values.data;
  const phone = input.phone.replace(/[\s()-]/g, "");
  const waitlistReference = `WL-${randomBytes(24).toString("hex").toUpperCase()}`;
  try {
    const position = await withDatabaseContext({ waitlistReference }, () => withRlsTransaction(async tx => {
      const event = await tx.event.findFirst({ where: { slug: input.eventSlug, status: "PUBLISHED", organizationId: PLATFORM_ORGANIZATION_ID, archivedAt: null }, select: { id: true, organizationId: true, registrationDeadline: true, registrationOpensAt: true } });
      const now = new Date();
      if (!event || event.registrationDeadline <= now || (event.registrationOpensAt && event.registrationOpensAt > now)) throw new RegistrationError("This event is not accepting waitlist requests.");
      await tx.$queryRaw`SELECT "id" FROM "Event" WHERE "id" = ${event.id} FOR UPDATE`;
      const category = await tx.ticketCategory.findFirst({ where: { id: input.categoryId, eventId: event.id, active: true }, select: { id: true, capacity: true } });
      if (!category) throw new RegistrationError("That ticket category is unavailable.");
      const allocated = await tx.$queryRaw<Array<{ position: number }>>`SELECT tiket_security.next_waitlist_position(${event.id}) AS position`;
      const nextPosition = allocated[0]?.position;
      if (!nextPosition) throw new RegistrationError("Could not assign a waitlist position.");
      await tx.waitlistEntry.create({ data: { reference: waitlistReference, organizationId: event.organizationId, eventId: event.id, ticketCategoryId: category.id, fullName: input.name, phone, email: input.email || null, quantity: input.quantity, position: nextPosition, activeKey: `${event.id}:${category.id}:${phone}` } });
      await tx.auditLog.create({ data: { organizationId: event.organizationId, action: "WAITLIST_JOINED", targetType: "WaitlistEntry", metadata: { eventId: event.id, position: nextPosition } } });
      return nextPosition;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }));
    return { ok: true as const, position };
  } catch (error) {
    if (error instanceof RegistrationError) return { ok: false as const, message: error.message };
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { ok: false as const, message: "You are already on this event's waitlist." };
    throw error;
  }
}

class RegistrationError extends Error {}

"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { requireSystemAdministrator } from "@/lib/authorization";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";
import { withRlsTransaction } from "@/lib/prisma";
import { storeEventAsset } from "@/lib/storage";

const ticketSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(500).optional().default(""),
  price: z.coerce.number().finite().min(0).max(100000000),
  capacity: z.coerce.number().int().min(1).max(100000),
});

const inputSchema = z.object({
  eventId: z.string().cuid().optional().or(z.literal("")),
  intent: z.enum(["DRAFT", "PREVIEW", "PUBLISH"]),
  name: z.string().trim().min(4).max(140),
  description: z.string().trim().min(20).max(10000),
  categoryId: z.string().cuid(),
  venue: z.string().trim().min(2).max(160),
  city: z.string().trim().min(2).max(100),
  address: z.string().trim().max(240).optional().default(""),
  startsAt: z.string().min(1),
  endsAt: z.string().optional().or(z.literal("")),
  registrationOpensAt: z.string().optional().or(z.literal("")),
  registrationDeadline: z.string().min(1),
  maxTicketsPerUser: z.coerce.number().int().min(1).max(100),
  contactInfo: z.string().trim().max(250).optional().default(""),
  terms: z.string().trim().max(5000).optional().default(""),
  currency: z.enum(["ETB", "USD", "EUR", "GBP"]),
  ticketName: z.array(z.string()),
  ticketDescription: z.array(z.string()),
  ticketPrice: z.array(z.string()),
  ticketCapacity: z.array(z.string()),
  paymentProvider: z.string().trim().max(100).optional().default(""),
  accountHolder: z.string().trim().max(120).optional().default(""),
  accountNumber: z.string().trim().max(120).optional().default(""),
  paymentInstructions: z.string().trim().max(2000).optional().default(""),
  externalUrl: z.string().trim().max(500).optional().default(""),
});

function parseAddisDate(value: string | undefined) {
  if (!value) return null;
  const normalized = value.length === 16 ? value + ":00" : value;
  const result = new Date(normalized + "+03:00");
  return Number.isFinite(result.getTime()) ? result : null;
}

function slugify(value: string) {
  const base = value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 64) || "event";
  return base + "-" + randomUUID().slice(0, 8);
}

function destinationSnapshot(method: { id: string; name: string; accountHolder: string | null; accountNumber: string | null; instructions: string; externalUrl: string | null; currency: string }) {
  return {
    paymentMethodId: method.id,
    provider: method.name,
    accountHolder: method.accountHolder,
    accountNumber: method.accountNumber,
    instructions: method.instructions,
    externalUrl: method.externalUrl,
    currency: method.currency,
  };
}

export async function savePlatformEvent(formData: FormData) {
  const actor = await requireSystemAdministrator();
  const raw = {
    ...Object.fromEntries(formData),
    ticketName: formData.getAll("ticketName").map(String),
    ticketDescription: formData.getAll("ticketDescription").map(String),
    ticketPrice: formData.getAll("ticketPrice").map(String),
    ticketCapacity: formData.getAll("ticketCapacity").map(String),
  };
  const parsed = inputSchema.safeParse(raw);
  if (!parsed.success) redirect("/admin/events/new?error=invalid");
  const input = parsed.data;
  const ticketResults = input.ticketName.map((name, index) => ticketSchema.safeParse({
    name,
    description: input.ticketDescription[index] || "",
    price: input.ticketPrice[index],
    capacity: input.ticketCapacity[index],
  }));
  const ticketTypes = ticketResults.flatMap(result => result.success ? [result.data] : []);
  if (ticketResults.length < 1 || ticketResults.length > 10 || ticketTypes.length !== ticketResults.length) redirect("/admin/events/new?error=tickets");
  const paymentMode: "PAID" | "FREE" = ticketTypes.some(ticket => ticket.price > 0) ? "PAID" : "FREE";
  if (paymentMode === "PAID" && (!input.paymentProvider || !input.accountHolder || !input.accountNumber || input.paymentInstructions.length < 10)) redirect("/admin/events/new?error=payment");
  if (input.externalUrl && !z.url().safeParse(input.externalUrl).success) redirect("/admin/events/new?error=payment-url");

  const startsAt = parseAddisDate(input.startsAt);
  const endsAt = parseAddisDate(input.endsAt);
  const opensAt = parseAddisDate(input.registrationOpensAt);
  const closesAt = parseAddisDate(input.registrationDeadline);
  const now = new Date();
  if (!startsAt || !closesAt || (input.endsAt && !endsAt) || (input.registrationOpensAt && !opensAt)
    || startsAt <= now || closesAt >= (endsAt || startsAt) || (opensAt && opensAt >= closesAt) || (endsAt && endsAt <= startsAt)) {
    redirect("/admin/events/new?error=dates");
  }

  const eventId = input.eventId || undefined;
  const existing = eventId ? await withRlsTransaction(tx => tx.event.findUnique({
    where: { id: eventId },
    select: { id: true, organizationId: true, slug: true, posterKey: true },
  })) : null;
  if (eventId && (!existing || existing.organizationId !== PLATFORM_ORGANIZATION_ID)) redirect("/admin/events?error=not-found");

  const posterFile = formData.get("poster");
  let posterKey = existing?.posterKey || null;
  let posterContentType: string | null = null;
  if (posterFile instanceof File && posterFile.size > 0) {
    const poster = await storeEventAsset(posterFile, PLATFORM_ORGANIZATION_ID, "poster");
    posterKey = poster.objectKey;
    posterContentType = poster.contentType;
  }
  const termsFile = formData.get("termsFile");
  let termsFileKey: string | null = null;
  let termsFileName: string | null = null;
  if (termsFile instanceof File && termsFile.size > 0) {
    const terms = await storeEventAsset(termsFile, PLATFORM_ORGANIZATION_ID, "terms");
    termsFileKey = terms.objectKey;
    termsFileName = terms.originalName;
  }

  const location = [input.venue, input.city, input.address].filter(Boolean).join(", ");
  const capacity = ticketTypes.reduce((sum, ticket) => sum + ticket.capacity, 0);
  let nextUrl: string;
  try {
    nextUrl = await withRlsTransaction(async tx => {
    const category = await tx.eventCategory.findFirst({ where: { id: input.categoryId, isSystem: true, active: true, organizationId: null }, select: { id: true } });
    if (!category) throw new Error("The selected event category is unavailable.");

    const priorMethods = eventId ? await tx.paymentMethod.findMany({
      where: { eventId, organizationId: PLATFORM_ORGANIZATION_ID },
      select: { id: true, name: true, accountHolder: true, accountNumber: true, instructions: true, externalUrl: true, currency: true },
    }) : [];
    if (priorMethods.length) {
      const oldMethodIds = priorMethods.map(method => method.id);
      const methodById = new Map(priorMethods.map(method => [method.id, method]));
      const payments = await tx.payment.findMany({ where: { paymentMethodId: { in: oldMethodIds } }, select: { id: true, paymentMethodId: true, destinationSnapshot: true }, take: 1000 });
      for (const payment of payments) {
        const method = methodById.get(payment.paymentMethodId);
        if (payment.destinationSnapshot === null && method) await tx.payment.update({ where: { id: payment.id }, data: { destinationSnapshot: destinationSnapshot(method) } });
      }
      const registrations = await tx.registration.findMany({
        where: { eventId, paymentMethodId: { in: oldMethodIds } },
        select: { id: true, paymentMethodId: true, paymentDestinationSnapshot: true },
        take: 1000,
      });
      for (const registration of registrations) {
        const method = registration.paymentMethodId ? methodById.get(registration.paymentMethodId) : undefined;
        if (registration.paymentDestinationSnapshot === null && method) await tx.registration.update({ where: { id: registration.id }, data: { paymentDestinationSnapshot: destinationSnapshot(method) } });
      }
    }

    const values = {
      categoryId: category.id,
      name: input.name,
      description: input.description,
      startsAt,
      endsAt,
      registrationOpensAt: opensAt,
      registrationDeadline: closesAt,
      maxTicketsPerUser: input.maxTicketsPerUser,
      location,
      venue: input.venue,
      city: input.city,
      address: input.address || null,
      capacity,
      paymentMode,
      currency: input.currency,
      contactInfo: input.contactInfo || null,
      terms: input.terms || null,
      ...(posterKey ? { posterKey } : {}),
      ...(posterContentType ? { posterContentType } : {}),
      ...(termsFileKey ? { termsFileKey, termsFileName } : {}),
      archivedAt: null,
      status: input.intent === "PUBLISH" ? "PUBLISHED" as const : "DRAFT" as const,
      approvedAt: input.intent === "PUBLISH" ? now : null,
      publishedAt: input.intent === "PUBLISH" ? now : null,
    };
    const event = eventId
      ? await tx.event.update({ where: { id: eventId }, data: values, select: { id: true, slug: true } })
      : await tx.event.create({ data: { ...values, organizationId: PLATFORM_ORGANIZATION_ID, slug: slugify(input.name) }, select: { id: true, slug: true } });

    const activeTypeNames = ticketTypes.map(ticket => ticket.name);
    await tx.ticketCategory.updateMany({ where: { eventId: event.id, active: true, name: { notIn: activeTypeNames } }, data: { active: false } });
    for (const ticket of ticketTypes) {
      const current = await tx.ticketCategory.findFirst({ where: { eventId: event.id, name: ticket.name }, select: { id: true } });
      const data = { description: ticket.description || null, price: ticket.price, capacity: ticket.capacity, active: true };
      if (current) await tx.ticketCategory.update({ where: { id: current.id }, data });
      else await tx.ticketCategory.create({ data: { eventId: event.id, name: ticket.name, ...data } });
    }

    if (paymentMode === "PAID") {
      // Reuse the existing event method even when it was deactivated. If an
      // older paid event has no method row, create one from the details in
      // this form so checkout can reliably find it by eventId.
      const current = priorMethods[0];
      const methodData = {
        name: input.paymentProvider,
        accountHolder: input.accountHolder,
        accountNumber: input.accountNumber,
        instructions: input.paymentInstructions,
        externalUrl: input.externalUrl || null,
        currency: input.currency,
        active: true,
      };
      if (current) await tx.paymentMethod.update({ where: { id: current.id }, data: methodData });
      else await tx.paymentMethod.create({ data: { organizationId: PLATFORM_ORGANIZATION_ID, eventId: event.id, ...methodData } });
      const method = await tx.paymentMethod.findFirstOrThrow({ where: { eventId: event.id, organizationId: PLATFORM_ORGANIZATION_ID, active: true } });
      await tx.registration.updateMany({
        where: { eventId: event.id, paymentMethodId: null, status: { in: ["AWAITING_PAYMENT", "PAYMENT_PENDING"] } },
        data: { paymentMethodId: method.id, paymentDestinationSnapshot: destinationSnapshot(method) },
      });
    } else {
      await tx.paymentMethod.updateMany({ where: { eventId: event.id }, data: { active: false } });
    }

    const snapshot = {
      name: input.name, description: input.description, categoryId: category.id,
      startsAt: startsAt.toISOString(), endsAt: endsAt?.toISOString() || null,
      registrationOpensAt: opensAt?.toISOString() || null, registrationDeadline: closesAt.toISOString(),
      location, venue: input.venue, city: input.city, address: input.address, capacity,
      paymentMode, currency: input.currency, ticketTypes: ticketTypes.map(ticket => ({ ...ticket })),
    };
    if (input.intent === "PUBLISH") {
      await tx.eventApproval.create({ data: { eventId: event.id, submittedBy: actor.id, reviewedById: actor.id, status: "APPROVED", snapshot: snapshot as Prisma.InputJsonValue, reviewedAt: now } });
    }
    await tx.auditLog.create({
      data: {
        organizationId: PLATFORM_ORGANIZATION_ID,
        actorId: actor.id,
        action: input.intent === "PUBLISH" ? "PLATFORM_EVENT_PUBLISHED" : eventId ? "PLATFORM_EVENT_UPDATED" : "PLATFORM_EVENT_DRAFT_CREATED",
        targetType: "Event",
        targetId: event.id,
        metadata: { slug: event.slug, paymentMode } as Prisma.InputJsonValue,
      },
    });
    if (input.intent === "PREVIEW") return "/admin/events/" + event.id + "/preview";
    if (input.intent === "PUBLISH") return "/events/" + event.slug + "?published=1";
    return "/admin/events?notice=saved";
    });
  } catch (error) {
    console.error("Failed to save or publish platform event", error);
    redirect("/admin/events/new?error=save");
  }

  revalidatePath("/");
  revalidatePath("/events");
  revalidatePath("/trips");
  revalidatePath("/charity");
  revalidatePath("/admin/events");
  redirect(nextUrl);
}

const eventCommandSchema = z.object({ eventId: z.string().cuid(), command: z.enum(["PUBLISH", "UNPUBLISH", "ARCHIVE"]) });

export async function updatePlatformEventStatus(formData: FormData) {
  const actor = await requireSystemAdministrator();
  const parsed = eventCommandSchema.parse(Object.fromEntries(formData));
  const now = new Date();
  await withRlsTransaction(async tx => {
    const event = await tx.event.findFirst({ where: { id: parsed.eventId, organizationId: PLATFORM_ORGANIZATION_ID }, select: { id: true, slug: true, startsAt: true, registrationDeadline: true } });
    if (!event) throw new Error("Event not found.");
    const data = parsed.command === "PUBLISH"
      ? { status: "PUBLISHED" as const, archivedAt: null, approvedAt: now, publishedAt: now }
      : parsed.command === "UNPUBLISH"
        ? { status: "APPROVED" as const, publishedAt: null }
        : { status: "CANCELLED" as const, archivedAt: now, publishedAt: null };
    if (parsed.command === "PUBLISH" && (event.startsAt <= now || event.registrationDeadline <= now)) throw new Error("Past events or closed booking windows cannot be published.");
    await tx.event.update({ where: { id: event.id }, data });
    await tx.auditLog.create({ data: { organizationId: PLATFORM_ORGANIZATION_ID, actorId: actor.id, action: "PLATFORM_EVENT_" + parsed.command, targetType: "Event", targetId: event.id, metadata: { slug: event.slug } } });
  });
  revalidatePath("/");
  revalidatePath("/events");
  revalidatePath("/trips");
  revalidatePath("/charity");
  revalidatePath("/admin/events");
  redirect("/admin/events?notice=updated");
}

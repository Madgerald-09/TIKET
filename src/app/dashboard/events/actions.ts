"use server";

import { revalidatePath } from "next/cache";
import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { Prisma, type Event } from "@/generated/prisma/client";
import { z } from "zod";
import { requireOrganizationRole, requireSystemAdministrator } from "@/lib/authorization";
import { prisma, withRlsTransaction } from "@/lib/prisma";

const eventInput = z.object({
  eventId: z.string().cuid().optional().or(z.literal("")),
  organizationId: z.cuid(),
  name: z.string().trim().min(4).max(140),
  description: z.string().trim().min(20).max(10000),
  category: z.enum(["Church Trips","Conferences","Youth Events","Retreats","Religious Celebrations","Seminars","Workshops","Community Events"]),
  startsAt: z.string().min(1),
  endsAt: z.string().optional().or(z.literal("")),
  registrationDeadline: z.string().min(1),
  location: z.string().trim().min(3).max(220),
  capacity: z.coerce.number().int().min(1).max(100000),
  ticketName: z.string().trim().min(2).max(80),
  price: z.coerce.number().min(0).max(100000000),
  contactInfo: z.string().trim().max(250).optional().or(z.literal("")),
  terms: z.string().trim().max(5000).optional().or(z.literal("")),
});

function toDate(value: string) {
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) throw new Error("Enter a valid event date and time.");
  return parsed;
}

function slugify(value: string) {
  return `${value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 75)}-${randomBytes(3).toString("hex")}`;
}

export async function submitEventForReview(formData: FormData) {
  const parsed = eventInput.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { ok: false as const, message: "Review the event information and try again." };
  const input = parsed.data;
  const startsAt = toDate(input.startsAt);
  const endsAt = input.endsAt ? toDate(input.endsAt) : null;
  const registrationDeadline = toDate(input.registrationDeadline);
  if (startsAt <= new Date() || registrationDeadline >= startsAt || (endsAt && endsAt <= startsAt)) return { ok: false as const, message: "Dates must be ordered: registration deadline, event start, then event end." };
  const scope = await requireOrganizationRole(input.organizationId, ["CHURCH_ADMIN"]);
  if (scope.organization.status !== "VERIFIED") return { ok: false as const, message: "Your organization must be verified before submitting events." };
  const categorySlug = input.category.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  await withRlsTransaction(async tx => {
    const category = await tx.eventCategory.findFirst({ where: { organizationId: null, slug: categorySlug } });
    if (!category) throw new Error("Event categories have not been seeded. Run npm run db:seed.");
    let event: Event;
    let keepPublicVersion = false;
    if (input.eventId) {
      const existingEvent = await tx.event.findFirst({ where: { id: input.eventId, organizationId: input.organizationId } });
      if (!existingEvent) throw new Error("Event not found in this organization.");
      event = existingEvent;
      const pending = await tx.eventApproval.findFirst({ where: { eventId: event.id, status: "PENDING" }, select: { id: true } });
      if (pending) throw new Error("This event already has a submission under review.");
      keepPublicVersion = event.status === "PUBLISHED";
      if (!keepPublicVersion) {
        await tx.event.update({ where: { id: event.id }, data: { categoryId: category.id, name: input.name, description: input.description, startsAt, endsAt, registrationDeadline, location: input.location, capacity: input.capacity, contactInfo: input.contactInfo || null, terms: input.terms || null, status: "PENDING_APPROVAL" } });
        await tx.ticketCategory.updateMany({ where: { eventId: event.id, active: true }, data: { active: false } });
        await tx.ticketCategory.create({ data: { eventId: event.id, name: input.ticketName, price: input.price, capacity: input.capacity } });
      }
    } else {
      event = await tx.event.create({
        data: {
          organizationId: input.organizationId,
          categoryId: category.id,
          name: input.name,
          slug: slugify(input.name),
          description: input.description,
          startsAt,
          endsAt,
          registrationDeadline,
          location: input.location,
          capacity: input.capacity,
          contactInfo: input.contactInfo || null,
          terms: input.terms || null,
          status: "PENDING_APPROVAL",
          ticketCategories: { create: { name: input.ticketName, price: input.price, capacity: input.capacity } },
        },
      });
    }
    const snapshot = {
      name: input.name, description: input.description, category: input.category,
      startsAt: startsAt.toISOString(), endsAt: endsAt?.toISOString() || null,
      registrationDeadline: registrationDeadline.toISOString(), location: input.location,
      capacity: input.capacity, contactInfo: input.contactInfo || null, terms: input.terms || null,
      ticketCategories: [{ name: input.ticketName, price: input.price, capacity: input.capacity }],
    } satisfies Prisma.InputJsonObject;
    await tx.eventApproval.create({ data: { eventId: event.id, submittedBy: scope.userId, status: "PENDING", snapshot } });
    await tx.auditLog.create({ data: { organizationId: input.organizationId, actorId: scope.userId, action: input.eventId ? "EVENT_EDIT_SUBMITTED_FOR_APPROVAL" : "EVENT_SUBMITTED_FOR_APPROVAL", targetType: "Event", targetId: event.id, metadata: { slug: event.slug, publicVersionRetained: keepPublicVersion } } });
  });
  revalidatePath("/dashboard");
  revalidatePath("/admin/events");
  return { ok: true as const };
}

const eventDecision = z.object({ approvalId: z.cuid(), decision: z.enum(["APPROVED", "REJECTED"]), reason: z.string().trim().max(1000).optional() });

export async function decideEventApproval(formData: FormData) {
  const actor = await requireSystemAdministrator();
  const parsed = eventDecision.safeParse(Object.fromEntries(formData));
  if (!parsed.success) throw new Error("Invalid event review request.");
  const { approvalId, decision, reason } = parsed.data;
  const reviewed = await withRlsTransaction(async tx => {
    const approval = await tx.eventApproval.findUnique({ where: { id: approvalId }, include: { event: { select: { id: true, organizationId: true, status: true, slug: true } } } });
    if (!approval || approval.status !== "PENDING") return false;
    const reviewedAt = new Date();
    const claimed = await tx.eventApproval.updateMany({
      where: { id: approval.id, status: "PENDING" },
      data: { status: decision, reason: reason || null, reviewedById: actor.id, reviewedAt },
    });
    if (claimed.count !== 1) return false;
    const replacingPublishedVersion = approval.event.status === "PUBLISHED";
    if (decision === "APPROVED") {
      const data = approval.snapshot as { name: string; description: string; category: string; startsAt: string; endsAt: string | null; registrationDeadline: string; location: string; capacity: number; contactInfo: string | null; terms: string | null; ticketCategories: { name: string; price: number; capacity: number }[] };
      const categorySlug = data.category.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      let category = await tx.eventCategory.findFirst({ where: { organizationId: null, slug: categorySlug } });
      if (!category) category = await tx.eventCategory.create({ data: { name: data.category, slug: categorySlug, isSystem: true } });
      await tx.event.update({
        where: { id: approval.eventId },
        data: {
          name: data.name, description: data.description, categoryId: category.id,
          startsAt: new Date(data.startsAt), endsAt: data.endsAt ? new Date(data.endsAt) : null,
          registrationDeadline: new Date(data.registrationDeadline), location: data.location,
          capacity: data.capacity, contactInfo: data.contactInfo, terms: data.terms,
          approvedAt: reviewedAt, status: approval.event.status === "PUBLISHED" ? "PUBLISHED" : "APPROVED",
          ticketCategories: { updateMany: { where: { active: true }, data: { active: false } }, create: data.ticketCategories.map(t => ({ name: t.name, price: t.price, capacity: t.capacity })) },
        },
      });
    } else if (approval.event.status !== "PUBLISHED") {
      await tx.event.update({ where: { id: approval.eventId }, data: { status: "REJECTED" } });
    }
    await tx.auditLog.create({ data: { actorId: actor.id, organizationId: approval.event.organizationId, action: `EVENT_${decision}`, targetType: "EventApproval", targetId: approval.id, metadata: { eventId: approval.eventId, reason: reason || null, publishedEdit: replacingPublishedVersion } } });
    return true;
  });
  revalidatePath("/admin/events");
  revalidatePath("/");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/organizations/[slug]", "page");
  if (!reviewed) redirect("/admin/events?notice=already-reviewed");
  redirect("/admin/events?notice=reviewed");
}

export async function publishApprovedEvent(formData: FormData) {
  const eventId = z.cuid().parse(formData.get("eventId"));
  const event = await prisma.event.findUnique({ where: { id: eventId }, select: { organizationId: true, status: true, registrationDeadline: true } });
  if (!event) throw new Error("Event not found.");
  const scope = await requireOrganizationRole(event.organizationId, ["CHURCH_ADMIN"]);
  if (scope.organization.status !== "VERIFIED" || event.status !== "APPROVED" || event.registrationDeadline <= new Date()) throw new Error("Only an approved event with an open registration window can be published.");
  await withRlsTransaction(async tx => {
    await tx.event.update({ where: { id: eventId }, data: { status: "PUBLISHED", publishedAt: new Date() } });
    await tx.auditLog.create({ data: { organizationId: event.organizationId, actorId: scope.userId, action: "EVENT_PUBLISHED", targetType: "Event", targetId: eventId } });
  });
  revalidatePath("/");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/organizations/[slug]", "page");
}

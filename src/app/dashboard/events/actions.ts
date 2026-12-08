"use server";

import { revalidatePath } from "next/cache";
import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { Prisma, type Event } from "@/generated/prisma/client";
import { z } from "zod";
import { requireOrganizationRole, requireSystemAdministrator } from "@/lib/authorization";
import { eventTicketTypesInput } from "@/lib/event-ticket-input";
import { organizationIdInput } from "@/lib/organization-id";
import { prisma, withRlsTransaction } from "@/lib/prisma";
import { createNotifications, notifyPlatformAdministrators } from "@/lib/notifications";
import {
  assertEventAssetKeyForOrganization,
  deletePrivateObject,
  EventAssetError,
  type EventAssetKind,
  storeEventAsset,
  verifyEventAssetUpload,
} from "@/lib/storage";

const eventFieldLabels: Record<string, string> = {
  eventId: "Event",
  organizationId: "Organization",
  name: "Event name",
  description: "Description",
  category: "Category",
  startsAt: "Event starts",
  endsAt: "Event ends",
  registrationDeadline: "Registration deadline",
  location: "Location",
  ticketCategories: "Ticket type details",
  ticketCapacity: "Ticket quantity",
  ticketName: "Ticket type name",
  ticketPrice: "Ticket price",
  ticketDescription: "Ticket notes",
  contactInfo: "Event contact information",
  terms: "Terms and conditions",
  posterKey: "Event poster",
  termsFileKey: "Terms PDF",
};

const eventInput = z.object({
  eventId: z.string().cuid().optional().or(z.literal("")),
  organizationId: organizationIdInput,
  name: z.string().trim().min(4).max(140),
  description: z.string().trim().min(20).max(10000),
  category: z.enum(["Church Trips","Conferences","Youth Events","Retreats","Religious Celebrations","Seminars","Workshops","Community Events"]),
  startsAt: z.string().min(1),
  endsAt: z.string().optional().or(z.literal("")),
  registrationDeadline: z.string().min(1),
  location: z.string().trim().min(3).max(220),
  ticketCategories: eventTicketTypesInput,
  contactInfo: z.string().trim().max(250).optional().or(z.literal("")),
  terms: z.string().trim().max(5000).optional().or(z.literal("")),
  posterKey: z.string().max(200).optional().or(z.literal("")),
  posterContentType: z.string().max(100).optional().or(z.literal("")),
  termsFileKey: z.string().max(200).optional().or(z.literal("")),
  termsFileName: z.string().max(180).optional().or(z.literal("")),
  removePoster: z.enum(["true", ""]).optional(),
  removeTermsFile: z.enum(["true", ""]).optional(),
});

function parseDate(value: string) {
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) ? parsed : null;
}

function slugify(value: string) {
  return `${value.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 75)}-${randomBytes(3).toString("hex")}`;
}

function getOptionalFile(value: FormDataEntryValue | null) {
  if (value === null || value === "") return null;
  if (!(value instanceof File)) throw new EventAssetError("Choose a valid event file.");
  return value.size ? value : null;
}

function safeFileName(value: string) {
  return value.replace(/[\r\n"\\/]/g, "_").slice(0, 180) || "event-terms.pdf";
}

async function resolveEventAsset(
  objectKey: string,
  organizationId: string,
  kind: EventAssetKind,
  contentType: string,
) {
  if (process.env.STORAGE_DRIVER === "r2") {
    return verifyEventAssetUpload(objectKey, organizationId, kind);
  }
  assertEventAssetKeyForOrganization(objectKey, organizationId);
  const allowedType = kind === "poster"
    ? ["image/jpeg", "image/png", "image/webp"].includes(contentType)
    : contentType === "application/pdf";
  if (!allowedType) throw new EventAssetError("The saved event file has an invalid type. Upload it again.");
  return { objectKey, contentType, sizeBytes: 0 };
}

async function removeEventAssets(objectKeys: Array<string | null | undefined>, keep: Array<string | null | undefined>) {
  const retained = new Set(keep.filter((key): key is string => Boolean(key)));
  const uniqueKeys = [...new Set(objectKeys.filter((key): key is string => Boolean(key)))];
  for (const objectKey of uniqueKeys) {
    if (retained.has(objectKey)) continue;
    try {
      await deletePrivateObject(objectKey);
    } catch (error) {
      console.error("[TIKÉT] Could not remove replaced event asset.", error);
    }
  }
}

async function syncTicketCategories(
  tx: Prisma.TransactionClient,
  eventId: string,
  ticketTypes: Array<{ name: string; description?: string | null; price: number; capacity: number }>,
) {
  await tx.ticketCategory.updateMany({ where: { eventId, active: true }, data: { active: false } });
  for (const type of ticketTypes) {
    const existing = await tx.ticketCategory.findFirst({ where: { eventId, name: type.name }, select: { id: true } });
    const data = { name: type.name, description: type.description || null, price: type.price, capacity: type.capacity, active: true };
    if (existing) await tx.ticketCategory.update({ where: { id: existing.id }, data });
    else await tx.ticketCategory.create({ data: { eventId, ...data } });
  }
}

export async function submitEventForReview(formData: FormData) {
  const ticketNames = formData.getAll("ticketName");
  const ticketPrices = formData.getAll("ticketPrice");
  const ticketCapacities = formData.getAll("ticketCapacity");
  const ticketDescriptions = formData.getAll("ticketDescription");
  const values = Object.fromEntries(formData);
  delete values.ticketName;
  delete values.ticketPrice;
  delete values.ticketCapacity;
  delete values.ticketDescription;
  delete values.poster;
  delete values.termsFile;
  const ticketCategories = ticketNames.map((name, index) => ({
    name,
    price: ticketPrices[index],
    capacity: ticketCapacities[index],
    description: ticketDescriptions[index] ?? "",
  }));
  const parsed = eventInput.safeParse({ ...values, ticketCategories });
  if (!parsed.success) {
    const invalidFields = [...new Set(parsed.error.issues.map(issue => eventFieldLabels[String(issue.path[0])] || "Event information"))];
    return { ok: false as const, message: `Please complete or correct: ${invalidFields.join(", ")}.` };
  }
  const input = parsed.data;
  const startsAt = parseDate(input.startsAt);
  const endsAt = input.endsAt ? parseDate(input.endsAt) : null;
  const registrationDeadline = parseDate(input.registrationDeadline);
  if (!startsAt || !registrationDeadline || (input.endsAt && !endsAt)) {
    return { ok: false as const, message: "Enter valid event start, end, and registration deadline dates." };
  }
  if (startsAt <= new Date() || registrationDeadline >= startsAt || (endsAt && endsAt <= startsAt)) return { ok: false as const, message: "Dates must be ordered: registration deadline, event start, then event end." };
  const scope = await requireOrganizationRole(input.organizationId, ["CHURCH_ADMIN"]);
  if (scope.organization.status !== "VERIFIED") return { ok: false as const, message: "Your organization must be verified before submitting events." };
  const capacity = input.ticketCategories.reduce((sum, type) => sum + type.capacity, 0);

  let existingEvent: { id: string; status: string; posterKey: string | null; termsFileKey: string | null } | null = null;
  if (input.eventId) {
    existingEvent = await prisma.event.findFirst({
      where: { id: input.eventId, organizationId: input.organizationId },
      select: { id: true, status: true, posterKey: true, termsFileKey: true },
    });
    if (!existingEvent) return { ok: false as const, message: "Event not found in this organization." };
    const pendingApproval = await prisma.eventApproval.findFirst({ where: { eventId: existingEvent.id, status: "PENDING" }, select: { id: true } });
    if (pendingApproval) return { ok: false as const, message: "This event already has a submission under review." };
  }

  let posterFile: File | null;
  let termsFile: File | null;
  try {
    posterFile = getOptionalFile(formData.get("poster"));
    termsFile = getOptionalFile(formData.get("termsFile"));
  } catch (error) {
    if (error instanceof EventAssetError) return { ok: false as const, message: error.message };
    throw error;
  }

  let posterAsset: { objectKey: string; contentType: string; sizeBytes: number } | null = null;
  let termsAsset: { objectKey: string; contentType: string; sizeBytes: number; originalName?: string } | null = null;
  try {
    if (posterFile) {
      posterAsset = await storeEventAsset(posterFile, input.organizationId, "poster");
    } else if (input.removePoster !== "true" && input.posterKey) {
      posterAsset = await resolveEventAsset(input.posterKey, input.organizationId, "poster", input.posterContentType || "");
    }

    if (termsFile) {
      termsAsset = await storeEventAsset(termsFile, input.organizationId, "terms");
    } else if (input.removeTermsFile !== "true" && input.termsFileKey) {
      termsAsset = {
        ...await resolveEventAsset(input.termsFileKey, input.organizationId, "terms", "application/pdf"),
        originalName: safeFileName(input.termsFileName || "event-terms.pdf"),
      };
    }
  } catch (error) {
    if (error instanceof EventAssetError) return { ok: false as const, message: error.message };
    throw error;
  }

  const posterKey = posterAsset?.objectKey || null;
  const posterContentType = posterAsset?.contentType || null;
  const termsFileKey = termsAsset?.objectKey || null;
  const termsFileName = termsAsset ? safeFileName(termsAsset.originalName || input.termsFileName || "event-terms.pdf") : null;
  const categorySlug = input.category.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  const submission = await withRlsTransaction(async tx => {
    const category = await tx.eventCategory.findFirst({ where: { organizationId: null, slug: categorySlug } });
    if (!category) throw new Error("Event categories have not been seeded. Run npm run db:seed.");
    let event: Event;
    let keepPublicVersion = false;
    let oldPosterKey: string | null = null;
    let oldTermsFileKey: string | null = null;
    if (input.eventId) {
      const existingEvent = await tx.event.findFirst({ where: { id: input.eventId, organizationId: input.organizationId } });
      if (!existingEvent) throw new Error("Event not found in this organization.");
      event = existingEvent;
      oldPosterKey = existingEvent.posterKey;
      oldTermsFileKey = existingEvent.termsFileKey;
      const pending = await tx.eventApproval.findFirst({ where: { eventId: event.id, status: "PENDING" }, select: { id: true } });
      if (pending) throw new Error("This event already has a submission under review.");
      keepPublicVersion = event.status === "PUBLISHED";
      if (!keepPublicVersion) {
        await tx.event.update({
          where: { id: event.id },
          data: {
            categoryId: category.id, name: input.name, description: input.description, startsAt, endsAt,
            registrationDeadline, location: input.location, capacity, contactInfo: input.contactInfo || null,
            terms: input.terms || null, posterKey, posterContentType, termsFileKey, termsFileName,
            status: "PENDING_APPROVAL",
          },
        });
        await syncTicketCategories(tx, event.id, input.ticketCategories);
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
          capacity,
          contactInfo: input.contactInfo || null,
          terms: input.terms || null,
          posterKey,
          posterContentType,
          termsFileKey,
          termsFileName,
          status: "PENDING_APPROVAL",
          ticketCategories: {
            create: input.ticketCategories.map(type => ({
              name: type.name,
              description: type.description || null,
              price: type.price,
              capacity: type.capacity,
            })),
          },
        },
      });
    }
    const snapshot = {
      name: input.name, description: input.description, category: input.category,
      startsAt: startsAt.toISOString(), endsAt: endsAt?.toISOString() || null,
      registrationDeadline: registrationDeadline.toISOString(), location: input.location,
      capacity, contactInfo: input.contactInfo || null, terms: input.terms || null,
      posterKey, posterContentType, termsFileKey, termsFileName,
      ticketCategories: input.ticketCategories.map(type => ({
        name: type.name,
        description: type.description || null,
        price: type.price,
        capacity: type.capacity,
      })),
    } satisfies Prisma.InputJsonObject;
    await tx.eventApproval.create({ data: { eventId: event.id, submittedBy: scope.userId, status: "PENDING", snapshot } });
    await tx.auditLog.create({ data: { organizationId: input.organizationId, actorId: scope.userId, action: input.eventId ? "EVENT_EDIT_SUBMITTED_FOR_APPROVAL" : "EVENT_SUBMITTED_FOR_APPROVAL", targetType: "Event", targetId: event.id, metadata: { slug: event.slug, publicVersionRetained: keepPublicVersion } } });
    await createNotifications(tx, [scope.userId], {
      organizationId: input.organizationId,
      type: "EVENT_REVIEW",
      title: "Event submitted for review",
      body: `${input.name} is waiting for administrator review.`,
      href: "/dashboard",
      data: { eventId: event.id, eventSlug: event.slug },
    });
    await notifyPlatformAdministrators(tx, input.organizationId, {
      type: "EVENT_REVIEW",
      title: "Event needs review",
      body: `${input.name} has been submitted for administrator review.`,
      href: "/admin/events",
      data: { eventId: event.id, eventSlug: event.slug },
    });
    return { keepPublicVersion, oldPosterKey, oldTermsFileKey };
  });
  if (!submission.keepPublicVersion) {
    await removeEventAssets(
      [submission.oldPosterKey, submission.oldTermsFileKey],
      [posterKey, termsFileKey],
    );
  }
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
    const approval = await tx.eventApproval.findUnique({
      where: { id: approvalId },
      include: {
        event: {
          select: {
            id: true,
            organizationId: true,
            status: true,
            slug: true,
            name: true,
            posterKey: true,
            posterContentType: true,
            termsFileKey: true,
            termsFileName: true,
            organization: { select: { slug: true } },
          },
        },
      },
    });
    if (!approval || approval.status !== "PENDING") return { reviewed: false as const, cleanup: [] as string[], retained: [] as string[] };
    const reviewedAt = new Date();
    const claimed = await tx.eventApproval.updateMany({
      where: { id: approval.id, status: "PENDING" },
      data: { status: decision, reason: reason || null, reviewedById: actor.id, reviewedAt },
    });
    if (claimed.count !== 1) return { reviewed: false as const, cleanup: [] as string[], retained: [] as string[] };
    const replacingPublishedVersion = approval.event.status === "PUBLISHED";
    let cleanup: Array<string | null> = [];
    let retained: Array<string | null> = [];
    if (decision === "APPROVED") {
      const data = approval.snapshot as {
        name: string;
        description: string;
        category: string;
        startsAt: string;
        endsAt: string | null;
        registrationDeadline: string;
        location: string;
        capacity: number;
        contactInfo: string | null;
        terms: string | null;
        posterKey?: string | null;
        posterContentType?: string | null;
        termsFileKey?: string | null;
        termsFileName?: string | null;
        ticketCategories: { name: string; description?: string | null; price: number; capacity: number }[];
      };
      const posterKey = Object.hasOwn(data, "posterKey") ? data.posterKey || null : approval.event.posterKey;
      const posterContentType = Object.hasOwn(data, "posterContentType") ? data.posterContentType || null : approval.event.posterContentType;
      const termsFileKey = Object.hasOwn(data, "termsFileKey") ? data.termsFileKey || null : approval.event.termsFileKey;
      const termsFileName = Object.hasOwn(data, "termsFileName") ? data.termsFileName || null : approval.event.termsFileName;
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
          posterKey, posterContentType, termsFileKey, termsFileName,
          approvedAt: reviewedAt, status: approval.event.status === "PUBLISHED" ? "PUBLISHED" : "APPROVED",
        },
      });
      await syncTicketCategories(tx, approval.eventId, data.ticketCategories);
      cleanup = [approval.event.posterKey, approval.event.termsFileKey];
      retained = [posterKey, termsFileKey];
    } else if (approval.event.status !== "PUBLISHED") {
      await tx.event.update({ where: { id: approval.eventId }, data: { status: "REJECTED" } });
      const data = approval.snapshot as { posterKey?: string | null; termsFileKey?: string | null };
      cleanup = [data.posterKey || null, data.termsFileKey || null];
      retained = [approval.event.posterKey, approval.event.termsFileKey];
    } else {
      const data = approval.snapshot as { posterKey?: string | null; termsFileKey?: string | null };
      cleanup = [data.posterKey || null, data.termsFileKey || null];
      retained = [approval.event.posterKey, approval.event.termsFileKey];
    }
    await tx.auditLog.create({ data: { actorId: actor.id, organizationId: approval.event.organizationId, action: `EVENT_${decision}`, targetType: "EventApproval", targetId: approval.id, metadata: { eventId: approval.eventId, reason: reason || null, publishedEdit: replacingPublishedVersion } } });
    const organizationAdmins = await tx.organizationMember.findMany({
      where: { organizationId: approval.event.organizationId, role: "CHURCH_ADMIN", status: "ACTIVE" },
      select: { userId: true },
    });
    await createNotifications(tx, organizationAdmins.map(member => member.userId), {
      organizationId: approval.event.organizationId,
      type: "EVENT_REVIEW",
      title: decision === "APPROVED" ? "Event approved" : "Event submission rejected",
      body: decision === "APPROVED"
        ? replacingPublishedVersion
          ? `${approval.event.name} was approved and its updated version remains published.`
          : `${approval.event.name} was approved. Open your organization workspace to publish it.`
        : `${approval.event.name} was rejected${reason ? `: ${reason}` : "."}`,
      href: `/dashboard/organizations/${approval.event.organization.slug}`,
      data: { eventId: approval.event.id, eventSlug: approval.event.slug, decision },
    });
    return {
      reviewed: true as const,
      cleanup: cleanup.filter((key): key is string => Boolean(key)),
      retained: retained.filter((key): key is string => Boolean(key)),
    };
  });
  await removeEventAssets(reviewed.cleanup, reviewed.retained);
  revalidatePath("/admin/events");
  revalidatePath("/");
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/organizations/[slug]", "page");
  if (!reviewed.reviewed) redirect("/admin/events?notice=already-reviewed");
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

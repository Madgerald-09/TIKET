"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@/generated/prisma/client";
import { z } from "zod";
import { requireOrganizationRole } from "@/lib/authorization";
import { withRlsTransaction } from "@/lib/prisma";
import { authPrisma } from "@/lib/auth-prisma";
import { organizationIdInput } from "@/lib/organization-id";

const profileSchema = z.object({ organizationId: organizationIdInput, name: z.string().trim().min(3).max(120), description: z.string().trim().max(2000), email: z.email().optional().or(z.literal("")), phone: z.string().trim().min(7).max(32), website: z.string().url().optional().or(z.literal("")), address: z.string().trim().min(3).max(240) });
const memberSchema = z.object({ organizationId: organizationIdInput, email: z.email(), role: z.enum(["CHURCH_ADMIN", "PAYMENT_VERIFIER", "ENTRANCE_STAFF"]) });
const methodSchema = z.object({ organizationId: organizationIdInput, methodId: z.cuid().optional().or(z.literal("")), name: z.string().trim().min(2).max(100), accountHolder: z.string().trim().max(160).optional(), accountNumber: z.string().trim().max(160).optional(), externalUrl: z.string().url().optional().or(z.literal("")), instructions: z.string().trim().min(10).max(2000), active: z.enum(["true", "false"]).default("true") });

export async function updateOrganizationProfile(formData: FormData) {
  const input = profileSchema.parse(Object.fromEntries(formData));
  const scope = await requireOrganizationRole(input.organizationId, ["CHURCH_ADMIN"]);
  await withRlsTransaction(tx => tx.organization.update({ where: { id: input.organizationId }, data: { name: input.name, description: input.description, email: input.email || null, phone: input.phone, website: input.website || null, address: input.address } }).then(() => undefined));
  revalidatePath(`/dashboard/organizations/${scope.organization.slug}/settings`);
  revalidatePath(`/organizations/${scope.organization.slug}`);
}

export async function assignOrganizationStaff(formData: FormData) {
  const input = memberSchema.parse(Object.fromEntries(formData));
  const scope = await requireOrganizationRole(input.organizationId, ["CHURCH_ADMIN"]);
  const user = await authPrisma.user.findUnique({ where: { email: input.email.toLowerCase() }, select: { id: true, banned: true } });
  if (!user || user.banned) throw new Error("That active user account was not found.");
  await withRlsTransaction(async tx => {
    await tx.organizationMember.upsert({ where: { organizationId_userId: { organizationId: input.organizationId, userId: user.id } }, create: { organizationId: input.organizationId, userId: user.id, role: input.role, status: "ACTIVE", invitedById: scope.userId }, update: { role: input.role, status: "ACTIVE", invitedById: scope.userId } });
    await tx.auditLog.create({ data: { actorId: scope.userId, organizationId: input.organizationId, action: "STAFF_ASSIGNED", targetType: "OrganizationMember", metadata: { email: input.email, role: input.role } } });
  });
  revalidatePath(`/dashboard/organizations/${scope.organization.slug}/settings`);
}

export async function removeOrganizationStaff(formData: FormData) {
  const input = z.object({ organizationId: organizationIdInput, userId: z.cuid() }).parse(Object.fromEntries(formData));
  const scope = await requireOrganizationRole(input.organizationId, ["CHURCH_ADMIN"]);
  await withRlsTransaction(tx => tx.organizationMember.updateMany({ where: { organizationId: input.organizationId, userId: input.userId }, data: { status: "SUSPENDED" } }).then(() => undefined));
  revalidatePath(`/dashboard/organizations/${scope.organization.slug}/settings`);
}

export async function savePaymentMethod(formData: FormData) {
  const input = methodSchema.parse(Object.fromEntries(formData));
  const scope = await requireOrganizationRole(input.organizationId, ["CHURCH_ADMIN"]);
  const data = { name: input.name, accountHolder: input.accountHolder || null, accountNumber: input.accountNumber || null, externalUrl: input.externalUrl || null, instructions: input.instructions, active: input.active === "true" };
  await withRlsTransaction(async tx => { if (input.methodId) await tx.paymentMethod.update({ where: { id: input.methodId, organizationId: input.organizationId }, data }); else await tx.paymentMethod.create({ data: { ...data, organizationId: input.organizationId } }); });
  revalidatePath(`/dashboard/organizations/${scope.organization.slug}/settings`);
}

export async function deletePaymentMethod(formData: FormData) {
  const input = z.object({ organizationId: organizationIdInput, methodId: z.cuid() }).parse(Object.fromEntries(formData));
  const scope = await requireOrganizationRole(input.organizationId, ["CHURCH_ADMIN"]);
  try { await withRlsTransaction(tx => tx.paymentMethod.delete({ where: { id: input.methodId } }).then(() => undefined)); } catch (error) { if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003")) throw error; await withRlsTransaction(tx => tx.paymentMethod.update({ where: { id: input.methodId }, data: { active: false } }).then(() => undefined)); }
  revalidatePath(`/dashboard/organizations/${scope.organization.slug}/settings`);
}


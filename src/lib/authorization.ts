import "server-only";
import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { MembershipRole } from "@/generated/prisma/client";

export class AuthorizationError extends Error {
  constructor(message = "You do not have permission to do that.") {
    super(message);
    this.name = "AuthorizationError";
  }
}

export async function getCurrentSession() {
  return auth.api.getSession({ headers: await headers() });
}

export async function requireUser() {
  const session = await getCurrentSession();
  if (!session || session.user.banned) throw new AuthorizationError("Sign in to continue.");
  if (!session.user.emailVerified) throw new AuthorizationError("Verify your email address before continuing.");
  return { user: session.user, session: session.session };
}

export async function requireOrganizationRole(organizationId: string, roles: MembershipRole[]) {
  const { user } = await requireUser();
  const organization = await prisma.organization.findUnique({
    where: { id: organizationId },
    select: { id: true, status: true, name: true, slug: true },
  });
  if (!organization) throw new AuthorizationError("Organization not found.");

  if (user.systemRole === "SUPER_ADMIN") {
    return { userId: user.id, organization, role: "SUPER_ADMIN" as const };
  }

  const membership = await prisma.organizationMember.findFirst({
    where: { organizationId, userId: user.id, status: "ACTIVE", role: { in: roles } },
    select: { role: true },
  });
  if (!membership) throw new AuthorizationError();
  return { userId: user.id, organization, role: membership.role };
}

export async function requireSystemAdministrator() {
  const { user } = await requireUser();
  if (user.systemRole !== "SUPER_ADMIN") throw new AuthorizationError();
  return user;
}

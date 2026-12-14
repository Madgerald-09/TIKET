import "server-only";
import { authPrisma } from "@/lib/auth-prisma";
import type { NotificationType, Prisma } from "@/generated/prisma/client";

type NotificationDetails = {
  type: NotificationType;
  title: string;
  body: string;
  href: string;
  organizationId?: string | null;
  data?: Prisma.InputJsonObject;
};

export async function createNotifications(tx: Prisma.TransactionClient, userIds: string[], details: NotificationDetails) {
  const recipients = [...new Set(userIds.filter(Boolean))];
  if (!recipients.length) return;

  await tx.notification.createMany({
    data: recipients.map(userId => ({
      userId,
      organizationId: details.organizationId ?? null,
      type: details.type,
      title: details.title,
      body: details.body,
      data: { href: details.href, ...(details.data ?? {}) },
    })),
  });
}

export async function notifyPlatformAdministrators(
  tx: Prisma.TransactionClient,
  organizationId: string,
  details: Omit<NotificationDetails, "organizationId">,
) {
  const administrators = await authPrisma.user.findMany({
    where: { systemRole: "SUPER_ADMIN", banned: false },
    select: { id: true },
  });
  await createNotifications(tx, administrators.map(user => user.id), { ...details, organizationId });
}

export async function notifyOrganizationStaffForRegistration(
  tx: Prisma.TransactionClient,
  organizationId: string,
  registrationId: string,
  details: Omit<NotificationDetails, "organizationId">,
) {
  const recipients = await tx.$queryRaw<Array<{ userId: string }>>`
    SELECT user_id AS "userId"
    FROM tiket_security.notification_recipients_for_registration(${organizationId}, ${registrationId})
  `;
  await createNotifications(tx, recipients.map(recipient => recipient.userId), {
    ...details,
    organizationId,
    data: { ...(details.data ?? {}), registrationId },
  });
}

export async function notifyRegistrationContact(
  tx: Prisma.TransactionClient,
  organizationId: string,
  registrationId: string,
  contactEmail: string | null,
  details: Omit<NotificationDetails, "organizationId">,
) {
  const registration = await tx.registration.findUnique({ where: { id: registrationId }, select: { userId: true } });
  if (registration?.userId) {
    await createNotifications(tx, [registration.userId], {
      ...details,
      organizationId,
      data: { ...(details.data ?? {}), registrationId },
    });
    return;
  }
  if (!contactEmail) return;
  const recipient = await authPrisma.user.findUnique({
    where: { email: contactEmail.trim().toLowerCase() },
    select: { id: true },
  });
  if (!recipient) return;

  await createNotifications(tx, [recipient.id], {
    ...details,
    organizationId,
    data: { ...(details.data ?? {}), registrationId },
  });
}

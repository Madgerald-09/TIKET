"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/authorization";
import { getInternalNotificationHref } from "@/lib/notification-url";
import { withRlsTransaction } from "@/lib/prisma";

async function requireUserId() {
  const session = await getCurrentSession();
  if (!session || session.user.banned) redirect("/login");
  if (!session.user.emailVerified) redirect("/login?verify=1");
  return session.user.id;
}

export async function markNotificationRead(formData: FormData) {
  const userId = await requireUserId();
  const notificationId = formData.get("notificationId");
  if (typeof notificationId !== "string" || !notificationId) return;

  await withRlsTransaction(async tx => {
    await tx.notification.updateMany({
      where: { id: notificationId, userId, readAt: null },
      data: { readAt: new Date() },
    });
  });
  revalidatePath("/notifications");
  revalidatePath("/dashboard");
}

export async function markAllNotificationsRead() {
  const userId = await requireUserId();
  await withRlsTransaction(async tx => {
    await tx.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
  });
  revalidatePath("/notifications");
  revalidatePath("/dashboard");
}

export async function openNotification(formData: FormData) {
  const userId = await requireUserId();
  const notificationId = formData.get("notificationId");
  if (typeof notificationId !== "string" || !notificationId) redirect("/notifications");

  const href = await withRlsTransaction(async tx => {
    const notification = await tx.notification.findFirst({
      where: { id: notificationId, userId },
      select: { data: true },
    });
    if (!notification) return "/notifications";

    await tx.notification.updateMany({
      where: { id: notificationId, userId, readAt: null },
      data: { readAt: new Date() },
    });
    return getInternalNotificationHref(notification.data);
  });

  revalidatePath("/notifications");
  revalidatePath("/dashboard");
  redirect(href);
}

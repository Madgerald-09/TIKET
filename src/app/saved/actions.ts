"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentSession } from "@/lib/authorization";
import { withRlsTransaction } from "@/lib/prisma";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";

export async function toggleSavedActivity(eventId: string) {
  const parsed = z.cuid().safeParse(eventId);
  if (!parsed.success) return { ok: false as const, message: "That activity is unavailable." };
  const session = await getCurrentSession();
  if (!session || session.user.banned) redirect("/login");
  if (!session.user.emailVerified) redirect("/login?verify=1");
  const saved = await withRlsTransaction(async tx => {
    const event = await tx.event.findFirst({ where: { id: parsed.data, status: "PUBLISHED", organizationId: PLATFORM_ORGANIZATION_ID, archivedAt: null }, select: { id: true } });
    if (!event) return null;
    const current = await tx.savedActivity.findUnique({ where: { userId_eventId: { userId: session.user.id, eventId: event.id } }, select: { id: true } });
    if (current) {
      await tx.savedActivity.delete({ where: { id: current.id } });
      return false;
    }
    await tx.savedActivity.create({ data: { userId: session.user.id, eventId: event.id } });
    return true;
  });
  if (saved === null) return { ok: false as const, message: "This activity is no longer available." };
  revalidatePath("/saved"); revalidatePath("/dashboard"); revalidatePath(`/events`);
  return { ok: true as const, saved };
}

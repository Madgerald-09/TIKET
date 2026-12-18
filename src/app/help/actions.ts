"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentSession } from "@/lib/authorization";
import { withDatabaseContext, withExplicitRlsTransaction } from "@/lib/prisma";
import { consumeRateLimit } from "@/lib/rate-limit";
import { notifyPlatformAdministrators } from "@/lib/notifications";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";

const schema = z.object({
  subject: z.string().trim().min(4).max(120),
  category: z.enum(["Account", "Events", "Bookings", "Payments", "Tickets", "Trips", "Charity", "Other"]),
  description: z.string().trim().min(20).max(4000),
  contactName: z.string().trim().min(2).max(120),
  contactEmail: z.email().max(254),
  contactPhone: z.string().trim().min(7).max(32),
  bookingReference: z.union([z.literal(""), z.string().trim().regex(/^TK-\d{4}-[A-F0-9]{24}$/)]).optional(),
});

export async function submitSupportRequest(formData: FormData): Promise<never> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/help?error=invalid");
  const input = parsed.data;
  const session = await getCurrentSession();
  const requestId = `SUP-${randomBytes(16).toString("hex").toUpperCase()}`;
  const normalizedPhone = input.contactPhone.replace(/[\s()-]/g, "");
  const capability = session && !session.user.banned ? { actorId: session.user.id, supportRequestId: requestId } : { supportRequestId: requestId };
  try {
    const outcome = await withDatabaseContext(capability, () => withExplicitRlsTransaction(capability, async tx => {
      if (!await consumeRateLimit(tx, `public-support:${normalizedPhone}`, 4, 3600)) return false;
      const request = await tx.supportRequest.create({ data: {
        id: requestId,
        ...(session && !session.user.banned ? { userId: session.user.id } : {}),
        contactName: input.contactName,
        contactEmail: input.contactEmail.toLowerCase(),
        contactPhone: normalizedPhone,
        subject: input.subject,
        category: input.category,
        description: input.description,
        bookingReference: input.bookingReference || null,
      } });
      await notifyPlatformAdministrators(tx, PLATFORM_ORGANIZATION_ID, {
        type: "SUPPORT_REQUEST", title: "New customer support request",
        body: `${input.contactName} opened: ${request.subject}`,
        href: "/admin/support", data: { supportRequestId: request.id },
      });
      return true;
    }));
    if (!outcome) redirect("/help?error=rate");
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error;
    console.error("Support request submission failed", error instanceof Error ? error.name : "Unknown error");
    redirect("/help?error=failed");
  }
  revalidatePath("/help");
  revalidatePath("/admin/support");
  revalidatePath("/admin");
  redirect("/help?submitted=1");
}

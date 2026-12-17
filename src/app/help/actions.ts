"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentSession } from "@/lib/authorization";
import { withRlsTransaction } from "@/lib/prisma";
import { notifyPlatformAdministrators } from "@/lib/notifications";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";

const schema = z.object({
  subject: z.string().trim().min(4).max(120),
  category: z.enum(["Account", "Events", "Bookings", "Payments", "Tickets", "Trips", "Charity", "Other"]),
  description: z.string().trim().min(20).max(4000),
  bookingReference: z.union([z.literal(""), z.string().trim().regex(/^TK-\d{4}-[A-F0-9]{24}$/)]).optional(),
});

export async function submitSupportRequest(formData: FormData): Promise<never> {
  const session = await getCurrentSession();
  if (!session || session.user.banned) redirect("/login");
  if (!session.user.emailVerified) redirect("/login?verify=1");
  const input = schema.safeParse(Object.fromEntries(formData));
  if (!input.success) redirect("/help?error=invalid");
  try {
    await withRlsTransaction(async tx => {
      const bookingReference = input.data.bookingReference || null;
      if (bookingReference) {
        const owned = await tx.registration.findFirst({ where: { reference: bookingReference, userId: session.user.id }, select: { id: true } });
        if (!owned) throw new Error("BOOKING_NOT_OWNED");
      }
      const request = await tx.supportRequest.create({ data: {
        userId: session.user.id,
        subject: input.data.subject,
        category: input.data.category,
        description: input.data.description,
        bookingReference,
      } });
      await notifyPlatformAdministrators(tx, PLATFORM_ORGANIZATION_ID, {
        type: "SUPPORT_REQUEST",
        title: "New customer support request",
        body: `${session.user.name} opened: ${request.subject}`,
        href: "/admin/support",
        data: { supportRequestId: request.id },
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message === "BOOKING_NOT_OWNED") redirect("/help?error=booking");
    console.error("Support request submission failed", error instanceof Error ? error.name : "Unknown error");
    redirect("/help?error=failed");
  }
  revalidatePath("/help");
  revalidatePath("/admin/support");
  revalidatePath("/admin");
  redirect("/help?submitted=1");
}

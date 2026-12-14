"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentSession } from "@/lib/authorization";
import { consumeRateLimit } from "@/lib/rate-limit";
import { prisma, withDatabaseContext, withRlsTransaction } from "@/lib/prisma";

const recoverySchema = z.object({
  reference: z.string().trim().toUpperCase().regex(/^TK-\d{4}-[A-F0-9]{24}$/),
  phone: z.string().trim().min(7).max(32),
});

function normalizePhone(phone: string) {
  return phone.replace(/[\s()-]/g, "");
}

export async function recoverRegistration(formData: FormData) {
  const session = await getCurrentSession();
  if (!session || session.user.banned) redirect("/login");
  if (!session.user.emailVerified) redirect("/login?verify=1");

  const parsed = recoverySchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/dashboard?view=participant&recovery=failed");
  const { reference, phone } = parsed.data;

  const matches = await withDatabaseContext({ registrationReference: reference }, async () => {
    const allowed = await withRlsTransaction(tx => consumeRateLimit(tx, `registration-recovery:${session.user.id}`, 10, 3600));
    if (!allowed) return false;

    const registration = await prisma.registration.findUnique({
      where: { reference },
      select: { userId: true, contactPhone: true },
    });
    if (!registration) return false;
    if (registration.userId) return registration.userId === session.user.id;
    return normalizePhone(registration.contactPhone) === normalizePhone(phone);
  });

  if (!matches) redirect("/dashboard?view=participant&recovery=failed");
  redirect(`/registrations/${encodeURIComponent(reference)}`);
}

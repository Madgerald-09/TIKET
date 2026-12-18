"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { randomBytes } from "node:crypto";
import { requireSystemAdministrator } from "@/lib/authorization";
import { withRlsTransaction } from "@/lib/prisma";
import { auth } from "@/lib/auth";

const administratorInput = z.object({ email: z.email(), grant: z.enum(["true", "false"]) });
const settingInput = z.object({ siteName: z.string().trim().min(2).max(80), supportEmail: z.email().or(z.literal("")), defaultLocale: z.enum(["en", "am"]) });

export async function setPlatformAdministrator(formData: FormData) {
  await requireSystemAdministrator();
  const input = administratorInput.parse(Object.fromEntries(formData));
  const email = input.email.trim().toLowerCase();
  if (input.grant === "true") {
    const existing = await withRlsTransaction(tx => tx.user.findUnique({ where: { email }, select: { id: true } }));
    if (!existing) {
      const origin = process.env.BETTER_AUTH_URL;
      if (!origin) throw new Error("BETTER_AUTH_URL is required to invite an administrator.");
      await auth.api.signUpEmail({ body: {
        email,
        name: email.split("@")[0] || "TIKÉT administrator",
        password: randomBytes(32).toString("base64url"),
        callbackURL: `${origin}/admin/login?verified=1`,
      } });
    }
  }
  await withRlsTransaction(async tx => {
    await tx.$executeRaw`SELECT tiket_security.set_platform_administrator(${email}, ${input.grant === "true"})`;
  });
  revalidatePath("/admin/administrators");
  revalidatePath("/dashboard");
  redirect(input.grant === "true" ? "/admin/administrators?updated=1" : "/admin/administrators?revoked=1");
}

export async function savePlatformSettings(formData: FormData) {
  const actor = await requireSystemAdministrator();
  const input = settingInput.parse(Object.fromEntries(formData));
  await withRlsTransaction(async tx => {
    for (const [key, value] of Object.entries(input)) {
      await tx.platformSetting.upsert({ where: { key }, create: { key, value, updatedById: actor.id }, update: { value, updatedById: actor.id } });
    }
  });
  revalidatePath("/admin/settings");
  revalidatePath("/", "layout");
  revalidatePath("/dashboard");
  revalidatePath("/events");
}

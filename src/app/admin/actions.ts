"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSystemAdministrator } from "@/lib/authorization";
import { withRlsTransaction } from "@/lib/prisma";

const administratorInput = z.object({ email: z.email(), grant: z.enum(["true", "false"]) });
const settingInput = z.object({ siteName: z.string().trim().min(2).max(80), supportEmail: z.email().or(z.literal("")), defaultLocale: z.enum(["en", "am"]) });

export async function setPlatformAdministrator(formData: FormData) {
  await requireSystemAdministrator();
  const input = administratorInput.parse(Object.fromEntries(formData));
  await withRlsTransaction(async tx => {
    await tx.$executeRaw`SELECT tiket_security.set_platform_administrator(${input.email}, ${input.grant === "true"})`;
  });
  revalidatePath("/admin/administrators");
  revalidatePath("/dashboard");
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

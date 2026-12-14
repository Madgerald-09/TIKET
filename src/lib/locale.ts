import "server-only";
import { cookies } from "next/headers";
import { authPrisma } from "@/lib/auth-prisma";
import { getCurrentSession } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import { isLocale, type Locale } from "@/lib/i18n";

export async function resolveLocale(userId?: string): Promise<Locale> {
  if (userId) {
    const user = await authPrisma.user.findUnique({ where: { id: userId }, select: { preferredLanguage: true } });
    if (isLocale(user?.preferredLanguage)) return user.preferredLanguage;
  }
  const cookieLocale = (await cookies()).get("tiket-locale")?.value;
  if (!userId && isLocale(cookieLocale)) return cookieLocale;
  const setting = await prisma.platformSetting.findUnique({ where: { key: "defaultLocale" }, select: { value: true } });
  return isLocale(setting?.value) ? setting.value : "am";
}

export async function getRequestLocale() {
  const session = await getCurrentSession();
  return resolveLocale(session?.user.id);
}

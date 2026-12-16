import "server-only";
import { cookies } from "next/headers";
import { authPrisma } from "@/lib/auth-prisma";
import { getCurrentSession } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import { isLocale, type Locale } from "@/lib/i18n";

export async function resolveLocale(userId?: string): Promise<Locale> {
  const cookieLocale = (await cookies()).get("tiket-locale")?.value;
  if (isLocale(cookieLocale)) return cookieLocale;
  if (userId) {
    const user = await authPrisma.user.findUnique({ where: { id: userId }, select: { preferredLanguage: true } });
    if (isLocale(user?.preferredLanguage)) return user.preferredLanguage;
  }
  const setting = await prisma.platformSetting.findUnique({ where: { key: "defaultLocale" }, select: { value: true } });
  return isLocale(setting?.value) ? setting.value : "am";
}

export async function getRequestLocale() {
  const jar = await cookies();
  const cookieLocale = jar.get("tiket-locale")?.value;
  if (isLocale(cookieLocale)) return cookieLocale;
  if (!jar.has("better-auth.session_token") && !jar.has("__Secure-better-auth.session_token")) return resolveLocale();
  const session = await getCurrentSession();
  return resolveLocale(session?.user.id);
}

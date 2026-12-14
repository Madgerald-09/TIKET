"use server";

import { cookies } from "next/headers";
import { getCurrentSession } from "@/lib/authorization";
import { authPrisma } from "@/lib/auth-prisma";
import { isLocale } from "@/lib/i18n";

export async function setPreferredLanguage(value: string) {
  if (!isLocale(value)) return;
  const jar = await cookies();
  jar.set("tiket-locale", value, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 60 * 60 * 24 * 365 });
  const session = await getCurrentSession();
  if (session && !session.user.banned) await authPrisma.user.update({ where: { id: session.user.id }, data: { preferredLanguage: value } });
}

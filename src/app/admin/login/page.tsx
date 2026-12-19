import { redirect } from "next/navigation";
import LoginForm from "@/app/login/login-form";
import { getCurrentSession } from "@/lib/authorization";
import { getRequestLocale } from "@/lib/locale";

export const dynamic = "force-dynamic";

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<{ verified?: string; verify?: string }> }) {
  const session = await getCurrentSession();
  if (session && !session.user.banned && session.user.emailVerified && session.user.systemRole === "SUPER_ADMIN") redirect("/admin");
  const { verified, verify } = await searchParams;
  const locale = await getRequestLocale();
  return <LoginForm locale={locale} emailVerified={verified === "1"} verificationRequired={verify === "1"} />;
}

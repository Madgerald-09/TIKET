import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/authorization";
import RegisterForm from "./register-form";
import { getRequestLocale } from "@/lib/locale";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const session = await getCurrentSession();
  if (session && !session.user.banned) {
    if (!session.user.emailVerified) redirect("/login?verify=1");
    redirect(session.user.systemRole === "SUPER_ADMIN" ? "/admin" : "/dashboard");
  }
  const locale = await getRequestLocale();
  return <RegisterForm locale={locale} />;
}

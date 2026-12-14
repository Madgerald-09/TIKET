import LoginForm from "./login-form";
import { getRequestLocale } from "@/lib/locale";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ verified?: string; verify?: string }>;
}) {
  const { verified, verify } = await searchParams;
  const locale = await getRequestLocale();
  return <LoginForm locale={locale} emailVerified={verified === "1"} verificationRequired={verify === "1"} />;
}

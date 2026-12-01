import LoginForm from "./login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ verified?: string; verify?: string }>;
}) {
  const { verified, verify } = await searchParams;
  return <LoginForm emailVerified={verified === "1"} verificationRequired={verify === "1"} />;
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { translate, type Locale } from "@/lib/i18n";

export default function LoginForm({ locale, emailVerified, verificationRequired }: { locale: Locale; emailVerified: boolean; verificationRequired: boolean }) {
  const am = locale === "am";
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState("");
  const [notice, setNotice] = useState(emailVerified
    ? translate(locale, "emailVerifiedNotice")
    : verificationRequired
      ? translate(locale, "verifyEmailNotice")
      : "");
  const [resendBusy, setResendBusy] = useState(false);
  const router = useRouter();
  async function signIn(form: FormData) {
    setError("");
    setBusy(true);
    try {
      const result = await authClient.signIn.email({
        email,
        password: String(form.get("password") || ""),
      });
      if (result.error) {
        const message = result.error.message || "Sign in failed.";
        setError(/email.*not.*verified|verify.*email/i.test(message)
          ? "Your email address is not verified yet. Verify it using the link in your inbox."
          : message);
        return;
      }
      router.replace("/admin");
      router.refresh();
    } catch {
      setError("Could not reach the sign in service. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function resendVerification() {
    if (!email) {
      setError("Enter your email address, then resend verification.");
      return;
    }
    setResendBusy(true);
    setError("");
    try {
      const result = await authClient.sendVerificationEmail({
        email,
        callbackURL: "/login?verified=1",
      });
      if (result.error) {
        setError(result.error.message || "Could not resend the verification email.");
        return;
      }
      setNotice("Verification request processed. Check your inbox and spam folder, or the server console during local development.");
    } catch {
      setError("Could not send the verification email. Try again later.");
    } finally {
      setResendBusy(false);
    }
  }

  async function requestPasswordSetup() {
    if (!email) { setError("Enter the approved administrator email first."); return; }
    setResendBusy(true);
    setError("");
    try {
      const result = await authClient.requestPasswordReset({ email, redirectTo: `${window.location.origin}/admin/reset-password` });
      if (result.error) { setError(result.error.message || "Could not send a password setup email."); return; }
      setNotice("If this is an approved administrator email, a password setup link is on its way. Verify the email address first if you have not already.");
    } catch { setError("Could not send the password setup email. Try again later."); }
    finally { setResendBusy(false); }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-lg items-center px-5 py-10">
      <section className="w-full rounded-2xl border border-[#e6e8e2] bg-white p-7 shadow-xl sm:p-8 md:p-10">
        <Link href="/" className="flex items-center gap-2 font-bold text-[var(--deep)]">
          <span className="grid size-9 place-items-center rounded-xl bg-[var(--deep)] font-serif text-[var(--gold)]">T</span>
          TIKÉT
        </Link>
        <p className="mt-10 text-xs font-bold tracking-[.18em] text-[var(--forest)]">{am ? "የTIKÉT መለያ" : "TIKÉT ACCOUNT"}</p>
        <h1 className="serif mt-2 text-3xl text-[var(--deep)]">{translate(locale, "welcomeBack")}</h1>
        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
          {am ? "የተፈቀደ አስተዳዳሪ ኢሜይልዎን በመጠቀም ይግቡ።" : "Sign in with an approved administrator email address."}
        </p>

        <form action={signIn} className="mt-7 space-y-4">
          <label className="block text-sm font-medium text-[#4b5750]">
            {translate(locale, "emailAddress")}
            <input
              name="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
              className="mt-1.5 h-11 w-full rounded-lg border border-[#dce2dc] px-3 outline-none focus:border-[var(--forest)]"
            />
          </label>

          <label className="block text-sm font-medium text-[#4b5750]">
            {translate(locale, "password")}
            <span className="relative mt-1.5 block">
              <input
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                className="h-11 w-full rounded-lg border border-[#dce2dc] px-3 pr-12 outline-none focus:border-[var(--forest)]"
              />
              <button
                type="button"
                aria-label={showPassword ? translate(locale, "hidePassword") : translate(locale, "showPassword")}
                aria-pressed={showPassword}
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-md text-[#59645e] hover:bg-[#f0f3ef] focus-visible:outline-2 focus-visible:outline-[var(--forest)]"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </span>
          </label>

          {notice && <p role="status" className="rounded-lg bg-[#edf5ef] p-3 text-sm text-[var(--forest)]">{notice}</p>}
          {error && (
            <div role="alert" className="rounded-lg bg-[#fbe8e5] p-3 text-sm text-[#a64239]">
              <p>{error}</p>
            </div>
          )}
          {(verificationRequired || /verif/i.test(error)) && (
            <button
              type="button"
              disabled={resendBusy}
              onClick={resendVerification}
              className="w-full rounded-lg border border-[var(--forest)] px-4 py-3 font-semibold text-[var(--forest)] disabled:opacity-60"
            >
              {resendBusy ? translate(locale, "sending") : translate(locale, "resendVerification")}
            </button>
          )}
          <button
            disabled={busy}
            className="w-full rounded-lg bg-[var(--forest)] px-4 py-3 font-semibold text-white disabled:opacity-60"
          >
            {busy ? translate(locale, "signingIn") : translate(locale, "signIn")}
          </button>
          <button type="button" disabled={resendBusy} onClick={requestPasswordSetup} className="w-full rounded-lg border border-[var(--line)] px-4 py-2.5 text-sm font-semibold text-[var(--forest)] disabled:opacity-60">
            {resendBusy ? "Sending…" : "Set or reset administrator password"}
          </button>
        </form>

        <p className="mt-5 text-xs leading-5 text-[var(--muted)]">{am ? "የአስተዳዳሪ መዳረሻ ከሌለዎት የመድረክ አስተዳዳሪን ያነጋግሩ።" : "Administrator access is granted by a platform administrator. This sign-in does not create a customer account."}</p>
      </section>
    </main>
  );
}

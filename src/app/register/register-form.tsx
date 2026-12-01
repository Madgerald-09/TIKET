"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, UserRound, UsersRound } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { authClient } from "@/lib/auth-client";
import { submitOrganizationApplication } from "@/app/organization-actions";

type AccountType = "individual" | "organization";
type RegisterStep = "choose" | "account" | "verification" | "organization";

export default function RegisterPage() {
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const router = useRouter();
  const [accountType, setAccountType] = useState<AccountType | null>(null);
  const [step, setStep] = useState<RegisterStep>("choose");
  const [error, setError] = useState("");
  const [accountExists, setAccountExists] = useState(false);
  const [busy, startTransition] = useTransition();
  const [accountBusy, setAccountBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [resendBusy, setResendBusy] = useState(false);
  const [resendMessage, setResendMessage] = useState("");
  const accountRequestActive = useRef(false);
  const [email, setEmail] = useState("");

  function chooseAccountType(type: AccountType) {
    setAccountType(type);
    setError("");
    setAccountExists(false);

    if (session) {
      if (type === "individual") {
        router.replace("/dashboard");
        router.refresh();
      } else {
        setStep("organization");
      }
      return;
    }

    setStep("account");
  }

  async function createAccount(form: FormData) {
    if (accountRequestActive.current) return;
    if (!accountType) {
      setError("Choose whether you are signing up as an individual or an organization.");
      return;
    }

    accountRequestActive.current = true;
    setError("");
    setAccountExists(false);
    setAccountBusy(true);

    try {
      const result = await authClient.signUp.email({
        name: String(form.get("name") || ""),
        email: String(form.get("email") || "").trim(),
        password: String(form.get("password") || ""),
        callbackURL: "/login?verified=1",
      });

      if (result.error) {
        const message = result.error.message || "Could not create your account.";
        const exists = /already exists|already registered|user exists/i.test(message);
        setAccountExists(exists);
        setError(
          exists
            ? "An account already uses this email. Sign in with that account, then apply for an organization from your dashboard."
            : message,
        );
        return;
      }

      setStep("verification");
    } catch {
      setError("Could not reach the sign up service. Check your connection and try again.");
    } finally {
      setAccountBusy(false);
      accountRequestActive.current = false;
    }
  }

  async function submitOrganization(form: FormData) {
    setError("");
    startTransition(async () => {
      try {
        const result = await submitOrganizationApplication(form);
        if (!result.ok) {
          setError(result.message);
          return;
        }
        router.replace("/dashboard");
        router.refresh();
      } catch {
        setError("Could not submit the organization. Check your connection and try again.");
      }
    });
  }

  async function resendVerification() {
    setResendBusy(true);
    setResendMessage("");
    try {
      const result = await authClient.sendVerificationEmail({
        email,
        callbackURL: "/login?verified=1",
      });
      if (result.error) {
        setResendMessage(result.error.message || "Could not resend the verification email.");
        return;
      }
      setResendMessage("Verification request processed. Check your inbox and spam folder, or the server console during local development.");
    } catch {
      setResendMessage("Could not send the verification email. Try again later.");
    } finally {
      setResendBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl items-center justify-center px-4 py-8 sm:px-5 sm:py-10">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-[#e6e8e2] bg-white shadow-xl md:grid-cols-[.9fr_1.1fr]">
        <aside className="relative hidden flex-col justify-between overflow-hidden bg-[var(--deep)] p-9 text-white md:flex">
          <div>
            <Link href="/" className="font-bold tracking-wide">TIKÉT</Link>
            <p className="mt-16 text-xs font-bold tracking-[.2em] text-[var(--gold)]">ONE ACCOUNT, MORE POSSIBILITIES</p>
            <h1 className="serif mt-4 text-4xl leading-tight">Join your community.</h1>
            <p className="mt-4 leading-7 text-[#d5e2dc]">
              Sign up as an individual, or connect this same account to an organization you manage.
            </p>
          </div>
          <p className="text-xs text-[#a9bbb3]">Your Journey. Your Event. Your Ticket.</p>
          <div className="absolute -right-14 -top-14 size-52 rounded-full border border-[var(--gold)]/50 shadow-[0_0_0_20px_#f4c54212,0_0_0_44px_#f4c5420b]" />
        </aside>

        <section className="p-5 sm:p-7 md:p-10">
          <Link href="/" className="mb-8 inline-flex items-center gap-2 font-bold text-[var(--deep)] md:hidden">
            <span className="grid size-9 place-items-center rounded-xl bg-[var(--deep)] font-serif text-[var(--gold)]">T</span>
            TIKÉT
          </Link>

          {step === "choose" && (
            sessionPending ? (
              <p className="py-10 text-center text-sm text-[var(--muted)]">Checking your account…</p>
            ) : (
              <>
                <p className="text-xs font-bold tracking-[.18em] text-[var(--forest)]">SIGN UP</p>
                <h2 className="serif mt-2 text-3xl text-[var(--deep)]">
                  {session ? "What would you like to do?" : "Choose how to sign up"}
                </h2>
                <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
                  {session ? `Continue as ${session.user.name}.` : "Choose the option that fits you."}
                </p>

                <div className="mt-6 grid gap-3">
                  <button
                    type="button"
                    onClick={() => chooseAccountType("individual")}
                    className="group flex w-full items-start gap-4 rounded-xl border border-[#dce2dc] bg-white p-4 text-left transition hover:border-[var(--forest)] hover:bg-[#f7faf7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--forest)]"
                  >
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#edf5ef] text-[var(--forest)]">
                      <UserRound size={21} />
                    </span>
                    <span>
                      <span className="block font-semibold text-[var(--deep)]">
                        {session ? "Individual" : "Sign up as an individual"}
                      </span>
                      <span className="mt-1 block text-sm text-[var(--muted)]">
                        For personal event tickets.
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => chooseAccountType("organization")}
                    className="group flex w-full items-start gap-4 rounded-xl border border-[#dce2dc] bg-white p-4 text-left transition hover:border-[var(--forest)] hover:bg-[#f7faf7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--forest)]"
                  >
                    <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#fff6dc] text-[#866314]">
                      <UsersRound size={21} />
                    </span>
                    <span>
                      <span className="block font-semibold text-[var(--deep)]">
                        {session ? "Add an organization" : "Sign up for an organization"}
                      </span>
                      <span className="mt-1 block text-sm text-[var(--muted)]">
                        Apply to manage organization events.
                      </span>
                    </span>
                  </button>
                </div>

                {!session && (
                  <p className="mt-6 text-sm text-[var(--muted)]">
                    Already have an account?{" "}
                    <Link className="font-semibold text-[var(--forest)]" href="/login">Sign in</Link>
                  </p>
                )}
              </>
            )
          )}

          {step === "account" && (
            <>
              <p className="text-xs font-bold tracking-[.18em] text-[var(--forest)]">
                {accountType === "organization" ? "ORGANIZATION SIGN UP · STEP 1 OF 2" : "INDIVIDUAL SIGN UP"}
              </p>
              <h2 className="serif mt-2 text-3xl text-[var(--deep)]">
                {accountType === "organization" ? "Create your account" : "Create your individual account"}
              </h2>
              <p className="mt-2 text-sm text-[var(--muted)]">
                {accountType === "organization"
                  ? "First create your account. Then submit your organization for approval."
                  : "Use this account to register for events and access your tickets."}
              </p>

              <form action={createAccount} className="mt-6 space-y-4">
                <Field name="name" label="Full name" required autoComplete="name" />
                <Field
                  name="email"
                  label="Email address"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
                <label className="block text-sm font-medium text-[#4b5750]">
                  Password
                  <span className="relative mt-1.5 block">
                    <input
                      name="password"
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={12}
                      autoComplete="new-password"
                      className="h-11 w-full rounded-lg border border-[#dce2dc] px-3 pr-12 outline-none focus:border-[var(--forest)] focus:ring-2 focus:ring-[#176b4515]"
                    />
                    <button
                      type="button"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-md text-[#59645e] hover:bg-[#f0f3ef] focus-visible:outline-2 focus-visible:outline-[var(--forest)]"
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </span>
                </label>
                <p className="text-xs text-[var(--muted)]">Use at least 12 characters.</p>
                {error && (
                  <Error>
                    {error}
                    {accountExists && (
                      <> <Link className="font-semibold underline" href="/login">Sign in</Link></>
                    )}
                  </Error>
                )}
                <button
                  disabled={accountBusy}
                  className="w-full rounded-lg bg-[var(--forest)] px-4 py-3 font-semibold text-white disabled:cursor-wait disabled:opacity-60"
                >
                  {accountBusy ? "Creating account…" : "Create account →"}
                </button>
              </form>

              <button
                type="button"
                onClick={() => { setStep("choose"); setError(""); }}
                className="mt-4 text-sm font-semibold text-[var(--forest)] hover:underline"
              >
                ← Change signup type
              </button>
              <p className="mt-4 text-sm text-[var(--muted)]">
                Already have an account?{" "}
                <Link className="font-semibold text-[var(--forest)]" href="/login">Sign in</Link>
              </p>
            </>
          )}

          {step === "verification" && (
            <>
              <p className="text-xs font-bold tracking-[.18em] text-[var(--forest)]">VERIFY YOUR EMAIL</p>
              <h2 className="serif mt-2 text-3xl text-[var(--deep)]">Check your inbox</h2>
              <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
                We sent a verification link to <b className="text-[var(--deep)]">{email}</b>.
                Open the link before signing in.
              </p>
              <p className="mt-2 text-xs leading-5 text-[var(--muted)]">
                If you are running locally without email settings, the verification link is printed in the server console.
              </p>
              {resendMessage && (
                <p role="status" className="mt-4 rounded-lg bg-[#edf5ef] p-3 text-sm text-[var(--forest)]">
                  {resendMessage}
                </p>
              )}
              <button
                type="button"
                disabled={resendBusy}
                onClick={resendVerification}
                className="mt-5 w-full rounded-lg border border-[var(--forest)] px-4 py-3 font-semibold text-[var(--forest)] disabled:opacity-60"
              >
                {resendBusy ? "Sending…" : "Resend verification email"}
              </button>
              <Link
                href="/login"
                className="mt-4 block text-center text-sm font-semibold text-[var(--forest)] hover:underline"
              >
                Return to sign in
              </Link>
            </>
          )}

          {step === "organization" && (
            <>
              <p className="text-xs font-bold tracking-[.18em] text-[var(--forest)]">ORGANIZATION APPLICATION</p>
              <h2 className="serif mt-2 text-3xl text-[var(--deep)]">Organization details</h2>
              <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
                An administrator must approve your organization before it can publish events. This organization will be linked to your account, which you can also use for personal event tickets.
              </p>

              <form action={submitOrganization} className="mt-6 space-y-4">
                <Field name="name" label="Church or organization name" required minLength={3} />
                <Field name="email" label="Organization contact email (optional)" type="email" />
                <Field name="phone" label="Contact phone" type="tel" required />
                <Field name="address" label="Address or city" required />
                <label className="block text-sm font-medium text-[#4b5750]">
                  Description
                  <textarea
                    name="description"
                    rows={3}
                    maxLength={2000}
                    className="mt-1.5 w-full rounded-lg border border-[#dce2dc] px-3 py-2 outline-none focus:border-[var(--forest)]"
                    placeholder="Tell participants about your organization."
                  />
                </label>
                {error && <Error>{error}</Error>}
                <button
                  disabled={busy}
                  className="w-full rounded-lg bg-[var(--forest)] px-4 py-3 font-semibold text-white disabled:opacity-60"
                >
                  {busy ? "Submitting…" : "Submit for approval →"}
                </button>
              </form>

              <Link href="/dashboard" className="mt-4 inline-block text-sm font-semibold text-[var(--forest)] hover:underline">
                Apply later — open my dashboard
              </Link>
            </>
          )}

        </section>
      </div>
    </main>
  );
}

function Field({
  name,
  label,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { name: string; label: string }) {
  return (
    <label className="block text-sm font-medium text-[#4b5750]">
      {label}
      <input
        name={name}
        {...props}
        className="mt-1.5 h-11 w-full rounded-lg border border-[#dce2dc] px-3 outline-none focus:border-[var(--forest)] focus:ring-2 focus:ring-[#176b4515]"
      />
    </label>
  );
}

function Error({ children }: { children: React.ReactNode }) {
  return <p role="alert" className="rounded-lg bg-[#fbe8e5] p-3 text-sm text-[#a64239]">{children}</p>;
}

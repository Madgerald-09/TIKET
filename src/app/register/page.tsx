"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { authClient } from "@/lib/auth-client";
import { submitOrganizationApplication } from "@/app/organization-actions";

export default function RegisterPage() {
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const [error, setError] = useState("");
  const [accountExists, setAccountExists] = useState(false);
  const [step, setStep] = useState<"account" | "organization" | "pending">("account");
  const [busy, startTransition] = useTransition();
  const [accountBusy, setAccountBusy] = useState(false);
  const accountRequestActive = useRef(false);
  const [organizationName, setOrganizationName] = useState("");
  const [email, setEmail] = useState("");

  const visibleStep = session && step === "account" ? "organization" : step;

  async function createAccount(form: FormData) {
    if (accountRequestActive.current) return;
    accountRequestActive.current = true;
    setError("");
    setAccountExists(false);
    setAccountBusy(true);
    let result: Awaited<ReturnType<typeof authClient.signUp.email>>;
    try {
      result = await authClient.signUp.email({
      name: String(form.get("name") || ""),
      email: String(form.get("email") || "").trim(),
      password: String(form.get("password") || ""),
      });
    } catch {
      setError("Could not reach the sign up service. Check your connection and try again.");
      setAccountBusy(false);
      accountRequestActive.current = false;
      return;
    }
    setAccountBusy(false);
    accountRequestActive.current = false;
    if (result.error) {
      const message = result.error.message || "Could not create your account.";
      const exists = /already exists|already registered|user exists/i.test(message);
      setAccountExists(exists);
      setError(exists ? "An account already uses this email address. Sign in to continue, or use a different email." : message);
      return;
    }
    setStep("organization");
  }

  async function submitOrganization(form: FormData) {
    setError("");
    startTransition(async () => {
      const result = await submitOrganizationApplication(form);
      if (!result.ok) { setError(result.message); return; }
      setOrganizationName(result.organization.name);
      setStep("pending");
    });
  }

  return <main className="mx-auto flex min-h-screen max-w-6xl items-center justify-center px-5 py-10">
    <div className="grid w-full max-w-4xl overflow-hidden rounded-2xl border border-[#e6e8e2] bg-white shadow-xl md:grid-cols-[.9fr_1.1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[var(--deep)] p-9 text-white md:flex"><div><Link href="/" className="font-bold tracking-wide">TIKÉT</Link><p className="mt-16 text-xs font-bold tracking-[.2em] text-[var(--gold)]">ORGANIZER REGISTRATION</p><h1 className="serif mt-4 text-4xl leading-tight">Bring your community together.</h1><p className="mt-4 leading-7 text-[#d5e2dc]">Create an organizer account and submit your church or organization for verification.</p></div><p className="text-xs text-[#a9bbb3]">Your Journey. Your Event. Your Ticket.</p><div className="absolute -right-14 -top-14 size-52 rounded-full border border-[var(--gold)]/50 shadow-[0_0_0_20px_#f4c54212,0_0_0_44px_#f4c5420b]" /></aside>
      <section className="p-7 md:p-10">
        {visibleStep === "account" && <>{sessionPending ? <p className="py-10 text-center text-sm text-[var(--muted)]">Checking your account…</p> : <><p className="text-xs font-bold tracking-[.18em] text-[var(--forest)]">STEP 1 OF 2</p><h2 className="serif mt-2 text-3xl text-[var(--deep)]">Create your account</h2><p className="mt-2 text-sm text-[var(--muted)]">Use an email address you can access.</p><form action={createAccount} className="mt-7 space-y-4"><Field name="name" label="Full name" required autoComplete="name"/><Field name="email" label="Email address" type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)}/><Field name="password" label="Password" type="password" required minLength={12} autoComplete="new-password"/><p className="text-xs text-[var(--muted)]">Use at least 12 characters.</p>{error && <Error>{error}{accountExists && <> <Link className="font-semibold underline" href="/login">Sign in</Link></>}</Error>}<button disabled={accountBusy} className="w-full rounded-lg bg-[var(--forest)] px-4 py-3 font-semibold text-white disabled:cursor-wait disabled:opacity-60">{accountBusy ? "Creating account…" : "Create account →"}</button></form><p className="mt-5 text-sm text-[var(--muted)]">Already have an account? <Link className="font-semibold text-[var(--forest)]" href="/login">Sign in</Link></p></>}</>}
        {visibleStep === "organization" && <><p className="text-xs font-bold tracking-[.18em] text-[var(--forest)]">STEP 2 OF 2</p><h2 className="serif mt-2 text-3xl text-[var(--deep)]">Organization details</h2><p className="mt-2 text-sm text-[var(--muted)]">A platform administrator reviews each organization before it can publish events. Your sign-in email stays private; use the organization phone below for public contact.</p><form action={submitOrganization} className="mt-6 space-y-4"><Field name="name" label="Church or organization name" required minLength={3}/><Field name="phone" label="Contact phone" type="tel" required/><Field name="address" label="Address or city" required/><label className="block text-sm font-medium text-[#4b5750]">Description<textarea name="description" rows={3} maxLength={2000} className="mt-1.5 w-full rounded-lg border border-[#dce2dc] px-3 py-2 outline-none focus:border-[var(--forest)]" placeholder="Tell participants about your organization." /></label>{error && <Error>{error}</Error>}<button disabled={busy} className="w-full rounded-lg bg-[var(--forest)] px-4 py-3 font-semibold text-white disabled:opacity-60">{busy?"Submitting…":"Submit for verification →"}</button></form></>}
        {visibleStep === "pending" && <div className="py-10 text-center"><div className="mx-auto grid size-14 place-items-center rounded-full bg-[#fff4d7] text-2xl text-[#866314]">◷</div><h2 className="serif mt-5 text-3xl text-[var(--deep)]">Application submitted</h2><p className="mt-3 text-sm leading-6 text-[var(--muted)]"><b>{organizationName}</b> is pending verification. An administrator must approve it before event publishing is enabled.</p><Link href="/dashboard" className="mt-6 inline-block rounded-lg bg-[var(--forest)] px-5 py-3 font-semibold text-white">Open organizer dashboard</Link></div>}
      </section>
    </div>
  </main>;
}

function Field({ name, label, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { name: string; label: string }) { return <label className="block text-sm font-medium text-[#4b5750]">{label}<input name={name} {...props} className="mt-1.5 h-11 w-full rounded-lg border border-[#dce2dc] px-3 outline-none focus:border-[var(--forest)] focus:ring-2 focus:ring-[#176b4515]" /></label>; }
function Error({ children }: { children: React.ReactNode }) { return <p role="alert" className="rounded-lg bg-[#fbe8e5] p-3 text-sm text-[#a64239]">{children}</p>; }

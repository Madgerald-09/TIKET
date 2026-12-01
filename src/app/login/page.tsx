"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

export default function LoginPage() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function signIn(form: FormData) {
    setError(""); setBusy(true);
    const result = await authClient.signIn.email({ email: String(form.get("email") || ""), password: String(form.get("password") || "") });
    setBusy(false);
    if (result.error) { setError(result.error.message || "Sign in failed."); return; }
    router.replace("/dashboard"); router.refresh();
  }
  return <main className="mx-auto flex min-h-screen max-w-lg items-center px-5 py-10"><section className="w-full rounded-2xl border border-[#e6e8e2] bg-white p-8 shadow-xl md:p-10"><Link href="/" className="flex items-center gap-2 font-bold text-[var(--deep)]"><span className="grid size-9 place-items-center rounded-xl bg-[var(--deep)] font-serif text-[var(--gold)]">T</span>TIKÉT</Link><p className="mt-10 text-xs font-bold tracking-[.18em] text-[var(--forest)]">TIKÉT ACCOUNT</p><h1 className="serif mt-2 text-3xl text-[var(--deep)]">Welcome back</h1><p className="mt-2 text-sm text-[var(--muted)]">Sign in to view your registrations or open your organization workspace.</p><form action={signIn} className="mt-7 space-y-4"><label className="block text-sm font-medium">Email address<input name="email" type="email" autoComplete="email" required className="mt-1.5 h-11 w-full rounded-lg border border-[#dce2dc] px-3 outline-none focus:border-[var(--forest)]" /></label><label className="block text-sm font-medium">Password<input name="password" type="password" autoComplete="current-password" required className="mt-1.5 h-11 w-full rounded-lg border border-[#dce2dc] px-3 outline-none focus:border-[var(--forest)]" /></label>{error && <p role="alert" className="rounded-lg bg-[#fbe8e5] p-3 text-sm text-[#a64239]">{error}</p>}<button disabled={busy} className="w-full rounded-lg bg-[var(--forest)] px-4 py-3 font-semibold text-white disabled:opacity-60">{busy?"Signing in…":"Sign in"}</button></form><p className="mt-5 text-sm text-[var(--muted)]">New to TIKÉT? <Link className="font-semibold text-[var(--forest)]" href="/register">Register your organization</Link></p></section></main>;
}

"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export default function AdminResetPasswordPage() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get("token") || "";
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(formData: FormData) {
    setError("");
    const password = String(formData.get("password") || "");
    if (password.length < 12) { setError("Use at least 12 characters for your password."); return; }
    if (password !== String(formData.get("confirmPassword") || "")) { setError("The passwords do not match."); return; }
    if (!token) { setError("This password link is incomplete or has expired. Request a new one from the administrator sign-in page."); return; }
    setBusy(true);
    try {
      const result = await authClient.resetPassword({ newPassword: password, token });
      if (result.error) { setError(result.error.message || "Could not set the password."); return; }
      router.replace("/admin/login?passwordSet=1");
    } catch { setError("Could not reach the password service. Try again."); }
    finally { setBusy(false); }
  }
  return <main className="mx-auto flex min-h-screen max-w-lg items-center px-5 py-10"><section className="w-full rounded-2xl border border-[#e6e8e2] bg-white p-7 shadow-xl sm:p-9"><Link href="/admin/login" className="font-bold tracking-wide text-[var(--deep)]">TIKÉT · ADMIN</Link><h1 className="serif mt-8 text-3xl text-[var(--deep)]">Set administrator password</h1><p className="mt-2 text-sm leading-6 text-[var(--muted)]">Choose a password with at least 12 characters. This link is single use.</p><form action={submit} className="mt-6 space-y-4"><label className="block text-sm font-medium">New password<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required className="mt-1.5 h-11 w-full rounded-lg border border-[#dce2dc] px-3"/></label><label className="block text-sm font-medium">Confirm password<input name="confirmPassword" type="password" autoComplete="new-password" minLength={12} maxLength={128} required className="mt-1.5 h-11 w-full rounded-lg border border-[#dce2dc] px-3"/></label>{error&&<p role="alert" className="rounded-lg bg-[#fbe8e5] p-3 text-sm text-[#a64239]">{error}</p>}<button disabled={busy} className="w-full rounded-lg bg-[var(--forest)] px-4 py-3 font-semibold text-white disabled:opacity-60">{busy?"Saving…":"Set password"}</button></form></section></main>;
}

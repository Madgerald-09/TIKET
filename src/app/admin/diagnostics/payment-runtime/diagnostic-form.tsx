"use client";

import { useState, useTransition } from "react";
import { inspectPaymentRuntime, type PaymentRuntimeDiagnostic } from "./actions";

export default function PaymentRuntimeDiagnosticForm() {
  const [result, setResult] = useState<PaymentRuntimeDiagnostic | null>(null);
  const [busy, startTransition] = useTransition();

  function submit(formData: FormData) {
    startTransition(async () => setResult(await inspectPaymentRuntime(formData)));
  }

  return <section className="mt-6 rounded-2xl border border-[var(--line)] bg-white p-5">
    <p className="text-sm leading-6 text-[var(--muted)]">This temporary read-only check reports database identity and access booleans only. It does not show account numbers, customer contact details, connection strings, or secret values.</p>
    <form action={submit} className="mt-4 flex flex-col gap-3 sm:flex-row">
      <label className="flex-1 text-sm font-semibold">Booking reference
        <input name="reference" required pattern="TK-[0-9]{4}-[A-F0-9]{24}" maxLength={33} placeholder="TK-2026-…" className="mt-1.5 h-11 w-full rounded-xl border border-[var(--line)] px-3 font-mono text-sm"/>
      </label>
      <button disabled={busy} className="self-end rounded-xl bg-[var(--forest)] px-5 py-3 text-sm font-semibold text-white disabled:opacity-60">{busy ? "Checking…" : "Run read-only check"}</button>
    </form>
    {result && <pre role="status" className="mt-4 overflow-x-auto rounded-xl bg-[#f5f7f3] p-4 text-xs leading-5 text-[var(--deep)]">{JSON.stringify(result, null, 2)}</pre>}
  </section>;
}

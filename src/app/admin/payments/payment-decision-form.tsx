"use client";

import { useFormStatus } from "react-dom";
import { LoaderCircle } from "lucide-react";
import { decidePayment } from "@/app/dashboard/organizations/[slug]/payments/actions";

type Props = { paymentId: string; scope: "platform" | "organization" };

export default function PaymentDecisionForm({ paymentId, scope }: Props) {
  return (
    <form action={decidePayment} className="mt-5 grid gap-3 border-t border-[var(--line)] pt-4 lg:grid-cols-[minmax(200px,1fr)_auto_auto_auto]">
      <input type="hidden" name="paymentId" value={paymentId} />
      <input type="hidden" name="scope" value={scope} />
      <label className="sr-only" htmlFor={`review-note-${paymentId}`}>Review note</label>
      <textarea id={`review-note-${paymentId}`} name="note" maxLength={1000} rows={2} placeholder="Required for rejection or information requests" className="min-w-0 resize-y rounded-xl border border-[#dce2dc] bg-[#fbfcfa] px-3 py-2.5 text-sm outline-none transition placeholder:text-[#849087] focus:border-[var(--forest)] focus:ring-2 focus:ring-[#176c491a]" />
      <DecisionButtons />
    </form>
  );
}

function DecisionButtons() {
  const { pending } = useFormStatus();
  const base = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition disabled:cursor-wait disabled:opacity-60";
  return (
    <div className="contents">
      <button name="decision" value="MORE_INFO_REQUESTED" disabled={pending} className={`${base} border border-[var(--line)] bg-white text-[var(--deep)] hover:bg-[#f5f7f3]`}>Request details</button>
      <button name="decision" value="REJECTED" disabled={pending} className={`${base} border border-[#e7c8c5] bg-white text-[#a64239] hover:bg-[#fff6f5]`}>Reject</button>
      <button name="decision" value="APPROVED" disabled={pending} className={`${base} bg-[var(--forest)] text-white hover:bg-[var(--deep)]`}>
        {pending ? <><LoaderCircle size={16} className="animate-spin" /> Saving review…</> : "Approve and issue tickets"}
      </button>
    </div>
  );
}

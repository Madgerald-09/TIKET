"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { requestRefund } from "./refund-actions";

export default function RefundRequestForm({ reference }: { reference: string }) {
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);
  const [busy, startTransition] = useTransition();
  const router = useRouter();
  function submit(formData: FormData) {
    setMessage("");
    startTransition(async () => {
      const result = await requestRefund(formData);
      setMessage(result.message);
      setSuccess(result.ok);
      if (result.ok) router.refresh();
    });
  }
  return <form action={submit} className="mt-6 rounded-lg border border-[var(--line)] p-4"><h3 className="font-semibold text-[var(--deep)]">Request a refund</h3><p className="mt-1 text-xs leading-5 text-[var(--muted)]">The organizer reviews this request. The transfer itself happens outside TIKÉT.</p><input type="hidden" name="reference" value={reference}/><textarea name="reason" required minLength={10} maxLength={1000} rows={3} placeholder="Explain why you are requesting a refund" className="mt-3 w-full rounded-lg border border-[#dce2dc] px-3 py-2 text-sm"/>{message&&<p role={success?"status":"alert"} className={`mt-3 rounded-lg p-3 text-sm ${success?"bg-[#e2f2e7] text-[#287044]":"bg-[#fbe8e5] text-[#a64239]"}`}>{message}</p>}<button disabled={busy} className="mt-3 rounded-lg border border-[#d8ded8] px-4 py-2 text-sm font-semibold text-[var(--deep)] disabled:opacity-60">{busy?"Submitting…":"Submit refund request"}</button></form>;
}

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { requestRefund } from "./refund-actions";

export default function RefundRequestForm({ reference, response = false }: { reference: string; response?: boolean }) {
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
  return <form action={submit} className="mt-4 rounded-2xl border border-[var(--line)] bg-white p-4 sm:p-5"><h3 className="font-semibold text-[var(--deep)]">{response ? "Reply to the refund review" : "Request a refund"}</h3><p className="mt-1 text-xs leading-5 text-[var(--muted)]">{response ? "Send the additional information requested by the administrator. Your reply will return the request to review." : "Request a refund for this booking. TIKÉT administrators review it; any transfer happens outside TIKÉT."}</p><input type="hidden" name="reference" value={reference}/><label className="mt-3 block text-xs font-semibold text-[var(--muted)]">{response ? "Your response" : "Reason for the request"}<textarea name="reason" required minLength={10} maxLength={1000} rows={3} placeholder={response ? "Provide the requested details" : "Explain why you are requesting a refund"} className="mt-1.5 w-full rounded-xl border border-[#dce2dc] px-3 py-2 text-sm font-normal"/></label>{message&&<p role={success?"status":"alert"} className={`mt-3 rounded-lg p-3 text-sm ${success?"bg-[#e2f2e7] text-[#287044]":"bg-[#fbe8e5] text-[#a64239]"}`}>{message}</p>}<button disabled={busy} className="mt-3 min-h-11 rounded-xl bg-[var(--deep)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{busy?"Submitting…":response?"Send response":"Submit refund request"}</button></form>;
}

"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MessageSquareReply, Paperclip } from "lucide-react";
import { submitPaymentClarification } from "./actions";

export default function PaymentClarificationForm({ reference, phone, onDashboard = false }: { reference: string; phone: string; onDashboard?: boolean }) {
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, startTransition] = useTransition();
  const router = useRouter();

  function submit(formData: FormData) {
    setError("");
    setSent(false);
    startTransition(async () => {
      const result = await submitPaymentClarification(formData);
      if (!result.ok) { setError(result.message); return; }
      setSent(true);
      router.refresh();
    });
  }

  return <form action={submit} className="mt-4 space-y-3 rounded-2xl border border-[#d9e6ee] bg-white p-4">
    <input type="hidden" name="reference" value={reference}/>
    <input type="hidden" name="phone" value={phone}/>
    <label className="block text-sm font-semibold text-[var(--deep)]">Your reply
      <textarea name="message" maxLength={1000} rows={3} placeholder="Type the information the administrator requested…" className="mt-1.5 w-full rounded-xl border border-[var(--line)] px-3 py-2.5 font-normal outline-none focus:border-[var(--forest)] focus:ring-2 focus:ring-[#176c491a]"/>
    </label>
    <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-[#cbd8d0] bg-[#fbfcfa] px-3 py-3 text-sm text-[var(--deep)] transition hover:border-[var(--forest)]">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#edf5ef] text-[var(--forest)]"><Paperclip size={17}/></span>
      <span className="min-w-0"><span className="block font-semibold">Attach an image or document (optional)</span><span className="block text-xs text-[var(--muted)]">JPG, PNG, or PDF · up to 10 MB</span></span>
      <input name="attachment" type="file" accept="image/jpeg,image/png,application/pdf" className="sr-only" onChange={event => { const file = event.target.files?.[0]; const label = event.currentTarget.closest("label")?.querySelector("span span"); if (label) label.textContent = file?.name || "Attach an image or document (optional)"; }}/>
    </label>
    <p className="text-xs leading-5 text-[var(--muted)]">Send a written reply, an attachment, or both.</p>
    {error && <p role="alert" className="rounded-xl bg-[#fff0ee] p-3 text-sm text-[#963c35]">{error}</p>}
    {sent && <p role="status" className="rounded-xl bg-[#eaf5ed] p-3 text-sm text-[#176342]">Your response was sent to the administrator for review.</p>}
    <button disabled={busy} className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--deep)] disabled:cursor-wait disabled:opacity-60 sm:w-auto">
      <MessageSquareReply size={16}/>{busy ? "Sending response…" : onDashboard ? "Send response" : "Send response to administrator"}
    </button>
  </form>;
}

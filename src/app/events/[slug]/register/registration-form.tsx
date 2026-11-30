"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { joinEventWaitlist, submitEventRegistration } from "./actions";

type Category = { id: string; name: string; description: string | null; price: number; capacity: number; remaining: number };

export default function RegistrationForm({ eventSlug, categories, idempotencyKey }: { eventSlug: string; categories: Category[]; idempotencyKey: string }) {
  const [quantity, setQuantity] = useState(1);
  const [categoryId, setCategoryId] = useState(categories[0]?.id || "");
  const [error, setError] = useState("");
  const [waitlistMessage, setWaitlistMessage] = useState("");
  const [busy, startTransition] = useTransition();
  const router = useRouter();
  const selected = categories.find(c => c.id === categoryId);
  const soldOut = !!selected && selected.remaining < quantity;

  async function submit(formData: FormData) {
    setError("");
    const result = await submitEventRegistration(formData);
    if (!result.ok) { setError(result.message); return; }
    router.push(`/registrations/${result.reference}`);
  }

  async function joinWaitlist(formData: FormData) {
    setWaitlistMessage(""); setError("");
    startTransition(async () => {
      const result = await joinEventWaitlist(formData);
      if (!result.ok) setError(result.message);
      else setWaitlistMessage(`You are in position ${result.position} on the waitlist.`);
    });
  }

  return <div className="mt-6 rounded-xl border border-[var(--line)] bg-white p-5 md:p-6"><form action={submit} className="space-y-4">
    <input type="hidden" name="eventSlug" value={eventSlug}/><input type="hidden" name="idempotencyKey" value={idempotencyKey}/>
    <label className="block text-sm font-semibold text-[#4b5750]">Ticket category<select name="ticketCategoryId" required value={categoryId} onChange={e=>setCategoryId(e.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-[#dce2dc] bg-white px-3">{categories.map(category=><option key={category.id} value={category.id}>{category.name} · {category.price===0?"Free":`ETB ${category.price.toLocaleString()}`} · {category.remaining} left</option>)}</select></label>
    {selected?.description&&<p className="-mt-2 text-xs text-[var(--muted)]">{selected.description}</p>}
    <label className="block text-sm font-semibold text-[#4b5750]">Number of people<select value={quantity} onChange={e=>setQuantity(Number(e.target.value))} className="mt-1.5 h-11 w-full rounded-lg border border-[#dce2dc] bg-white px-3">{Array.from({length:Math.min(10,selected?.remaining||10)},(_,i)=>i+1).map(n=><option key={n} value={n}>{n}</option>)}</select></label>
    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--forest)]">Registration contact</p>
    <Field name="contactName" label="Your full name" required/><Field name="phone" label="Phone number" type="tel" required placeholder="+251 9..."/><Field name="email" label="Email address (optional)" type="email"/>
    <div><p className="mb-2 text-sm font-semibold text-[#4b5750]">Ticket holder names</p><div className="space-y-2">{Array.from({length:quantity},(_,index)=><label key={index} className="block text-xs text-[var(--muted)]">Ticket {index+1}<input name="participantName" required minLength={2} maxLength={120} placeholder="Full name on ticket" className="mt-1 h-10 w-full rounded-lg border border-[#dce2dc] px-3 text-sm text-[var(--charcoal)]"/></label>)}</div></div>
    {selected&&<div className="flex justify-between border-t border-[var(--line)] pt-3 text-sm"><span className="text-[var(--muted)]">Total due</span><b className="text-[var(--deep)]">{selected.price===0?"Free":`ETB ${(selected.price*quantity).toLocaleString()}`}</b></div>}
    <p className="rounded-lg bg-[#f5f2e9] p-3 text-xs leading-5 text-[#5b6257]">Payments are made directly to the organizer. TIKÉT never collects payment PINs, passwords, or OTPs. A submitted receipt does not confirm payment.</p>
    {error&&<p role="alert" className="rounded-lg bg-[#fbe8e5] p-3 text-sm text-[#a64239]">{error}</p>}{waitlistMessage&&<p role="status" className="rounded-lg bg-[#e2f2e7] p-3 text-sm text-[#287044]">{waitlistMessage}</p>}
    {soldOut&&<p className="text-sm font-semibold text-[#a64239]">This ticket category is sold out.</p>}
    {!soldOut&&<button disabled={busy||!selected} className="w-full rounded-lg bg-[var(--forest)] px-4 py-3 font-semibold text-white disabled:opacity-50">{busy?"Submitting…":"Continue to payment →"}</button>}
  </form>{soldOut&&<WaitlistForm eventSlug={eventSlug} categoryId={categoryId} quantity={quantity} action={joinWaitlist} busy={busy}/>}</div>;
}

function WaitlistForm({eventSlug,categoryId,quantity,action,busy}:{eventSlug:string;categoryId:string;quantity:number;action:(formData:FormData)=>void;busy:boolean}) { return <form action={action} className="space-y-3 rounded-lg border border-[#e6e8e2] bg-[#fbfaf7] p-4"><p className="text-sm font-semibold text-[var(--deep)]">Join the waitlist</p><input type="hidden" name="eventSlug" value={eventSlug}/><input type="hidden" name="categoryId" value={categoryId}/><input type="hidden" name="quantity" value={quantity}/><Field name="name" label="Full name" required/><Field name="phone" label="Phone number" required type="tel"/><Field name="email" label="Email (optional)" type="email"/><button disabled={busy} className="w-full rounded-lg border border-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-[var(--forest)]">{busy?"Joining…":"Join waitlist"}</button></form> }
function Field({name,label,...props}:React.InputHTMLAttributes<HTMLInputElement>&{name:string;label:string}) { return <label className="block text-sm font-semibold text-[#4b5750]">{label}<input name={name} {...props} className="mt-1.5 h-11 w-full rounded-lg border border-[#dce2dc] px-3 font-normal outline-none focus:border-[var(--forest)]"/></label> }

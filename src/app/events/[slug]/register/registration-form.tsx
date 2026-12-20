"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { translate, type Locale } from "@/lib/i18n";
import { getRegistrationSuccessPath } from "@/lib/registration-navigation";
import { joinEventWaitlist, submitEventRegistration } from "./actions";

type Category = { id: string; name: string; description: string | null; price: number; capacity: number; remaining: number };

export default function RegistrationForm({ eventSlug, categories, idempotencyKey, currency, locale }: { eventSlug: string; categories: Category[]; idempotencyKey: string; currency: string; locale: Locale }) {
  const [quantity, setQuantity] = useState(1);
  const [categoryId, setCategoryId] = useState(categories[0]?.id || "");
  const [ticketDelivery, setTicketDelivery] = useState<"EMAIL" | "TELEGRAM" | "WHATSAPP" | "PHYSICAL" | "OTHER">("EMAIL");
  const [error, setError] = useState("");
  const [waitlistMessage, setWaitlistMessage] = useState("");
  const [busy, startTransition] = useTransition();
  const router = useRouter();
  const selected = categories.find(category => category.id === categoryId);
  const soldOut = !!selected && (selected.remaining === 0 || selected.remaining < quantity);
  const am = locale === "am";

  function submit(formData: FormData) {
    setError("");
    startTransition(async () => {
      try {
        const result = await submitEventRegistration(formData);
        if (!result.ok) { setError(result.message); return; }
        const delivery = "delivery" in result ? result.delivery : undefined;
        router.push(getRegistrationSuccessPath(result.reference, result.free, delivery));
      } catch {
        setError("We could not complete the booking just now. Your card or account has not been charged. Please try again, or contact support if this keeps happening.");
      }
    });
  }
  async function joinWaitlist(formData: FormData) {
    setWaitlistMessage(""); setError("");
    startTransition(async () => {
      const result = await joinEventWaitlist(formData);
      if (!result.ok) setError(result.message);
      else setWaitlistMessage(am ? `በመጠባበቂያ ዝርዝሩ በቁጥር ${result.position} ላይ ነዎት።` : `You are in position ${result.position} on the waitlist.`);
    });
  }

  return <div className="registration-form-panel mt-6"><form action={submit} className="space-y-4">
    <input type="hidden" name="eventSlug" value={eventSlug}/><input type="hidden" name="idempotencyKey" value={idempotencyKey}/>
    <label className="block text-sm font-semibold text-[#4b5750]">{translate(locale,"ticketCategory")}<select name="ticketCategoryId" required value={categoryId} onChange={event=>setCategoryId(event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-[#dce2dc] bg-white px-3">{categories.map(category=><option key={category.id} value={category.id}>{category.name} · {category.price===0?translate(locale,"freeEvent"):`${currency} ${category.price.toLocaleString(locale==="am"?"am-ET":"en")}`} · {category.remaining} {am?"ቀሪ":"left"}</option>)}</select></label>
    {selected?.description&&<p className="-mt-2 text-xs text-[var(--muted)]">{selected.description}</p>}
    <label className="block text-sm font-semibold text-[#4b5750]">{translate(locale,"peopleCount")}<select value={quantity} onChange={event=>setQuantity(Number(event.target.value))} className="mt-1.5 h-11 w-full rounded-lg border border-[#dce2dc] bg-white px-3">{Array.from({length:Math.min(10,Math.max(1,selected?.remaining||1))},(_,index)=>index+1).map(number=><option key={number} value={number}>{number}</option>)}</select></label>
    <p className="text-xs font-semibold uppercase tracking-wider text-[var(--forest)]">{translate(locale,"regContact")}</p>
    <Field name="contactName" label={translate(locale,"fullName")} required/><Field name="phone" label={translate(locale,"phone")} type="tel" required placeholder="+251 9..."/><Field name="email" label="Email for ticket delivery (optional)" type="email" autoComplete="email"/>
    <label className="block text-sm font-semibold text-[#4b5750]">Additional delivery preference<select name="ticketDelivery" value={ticketDelivery} onChange={event=>setTicketDelivery(event.target.value as typeof ticketDelivery)} className="mt-1.5 h-11 w-full rounded-lg border border-[#dce2dc] bg-white px-3"><option value="EMAIL">Email only</option><option value="TELEGRAM">Telegram</option><option value="WHATSAPP">WhatsApp</option><option value="PHYSICAL">Printed ticket · collect at event</option><option value="OTHER">Other messaging app</option></select><span className="mt-1 block text-xs font-normal text-[var(--muted)]">If email delivery is unavailable, use your private booking page to view or download approved tickets. Other delivery preferences may require organizer follow-up.</span></label>
    {["TELEGRAM","WHATSAPP","OTHER"].includes(ticketDelivery)&&<Field name="ticketDeliveryContact" label={ticketDelivery === "TELEGRAM" ? "Telegram username or phone" : ticketDelivery === "WHATSAPP" ? "WhatsApp number" : "App name and username or number"} required placeholder={ticketDelivery === "TELEGRAM" ? "@username" : ticketDelivery === "WHATSAPP" ? "+251 9…" : "Signal · username"}/>}
    <div><p className="mb-2 text-sm font-semibold text-[#4b5750]">{translate(locale,"ticketHolders")}</p><div className="space-y-2">{Array.from({length:quantity},(_,index)=><label key={index} className="block text-xs text-[var(--muted)]">{am?"ቲኬት":"Ticket"} {index+1}<input name="participantName" required minLength={2} maxLength={120} placeholder={am?"በቲኬቱ ላይ የሚታይ ሙሉ ስም":"Full name on ticket"} className="mt-1 h-10 w-full rounded-lg border border-[#dce2dc] px-3 text-sm text-[var(--charcoal)]"/></label>)}</div></div>
    {selected&&<div className="flex justify-between border-t border-[var(--line)] pt-3 text-sm"><span className="text-[var(--muted)]">{translate(locale,"totalDue")}</span><b className="text-[var(--deep)]">{selected.price===0?translate(locale,"freeEvent"):`${currency} ${(selected.price*quantity).toLocaleString(locale==="am"?"am-ET":"en")}`}</b></div>}
    {selected&&selected.price>0&&<p className="rounded-lg bg-[#f5f2e9] p-3 text-xs leading-5 text-[#5b6257]">{translate(locale,"directPayment")} {translate(locale,"receiptNotConfirm")}</p>}
    {error&&<p role="alert" className="rounded-lg bg-[#fbe8e5] p-3 text-sm text-[#a64239]">{error}</p>}{waitlistMessage&&<p role="status" className="rounded-lg bg-[#e2f2e7] p-3 text-sm text-[#287044]">{waitlistMessage}</p>}
    {soldOut&&<p className="text-sm font-semibold text-[#a64239]">{translate(locale,"soldOut")}</p>}
    {!soldOut&&<button disabled={busy||!selected} className="w-full rounded-lg bg-[var(--forest)] px-4 py-3 font-semibold text-white disabled:opacity-50">{busy?translate(locale,"submitting"):selected?.price===0?translate(locale,"bookNow"):translate(locale,"continue")} →</button>}
  </form>{soldOut&&<WaitlistForm eventSlug={eventSlug} categoryId={categoryId} quantity={quantity} action={joinWaitlist} busy={busy} locale={locale}/>}</div>;
}

function WaitlistForm({eventSlug,categoryId,quantity,action,busy,locale}:{eventSlug:string;categoryId:string;quantity:number;action:(formData:FormData)=>void;busy:boolean;locale:Locale}) { return <form action={action} className="space-y-3 rounded-lg border border-[#e6e8e2] bg-[#fbfaf7] p-4"><p className="text-sm font-semibold text-[var(--deep)]">{translate(locale,"waitlist")}</p><input type="hidden" name="eventSlug" value={eventSlug}/><input type="hidden" name="categoryId" value={categoryId}/><input type="hidden" name="quantity" value={quantity}/><Field name="name" label={translate(locale,"fullName")} required/><Field name="phone" label={translate(locale,"phone")} required type="tel"/><Field name="email" label={translate(locale,"emailOptional")} type="email"/><button disabled={busy} className="w-full rounded-lg border border-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-[var(--forest)]">{busy?(locale==="am"?"በመቀላቀል ላይ…":"Joining…"):translate(locale,"waitlist")}</button></form> }
function Field({name,label,...props}:React.InputHTMLAttributes<HTMLInputElement>&{name:string;label:string}) { return <label className="block text-sm font-semibold text-[#4b5750]">{label}<input name={name} {...props} className="mt-1.5 h-11 w-full rounded-lg border border-[#dce2dc] px-3 font-normal outline-none focus:border-[var(--forest)]"/></label> }

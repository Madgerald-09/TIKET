"use client";

import Link from "next/link";
import { useState } from "react";
import { savePlatformEvent } from "./actions";

type TicketValue = { name: string; description?: string | null; price: number; capacity: number };
type EventValue = {
  id: string;
  name: string;
  description: string;
  categoryId: string;
  venue: string | null;
  city: string | null;
  address: string | null;
  startsAt: Date;
  endsAt: Date | null;
  registrationOpensAt: Date | null;
  registrationDeadline: Date;
  maxTicketsPerUser: number;
  contactInfo: string | null;
  terms: string | null;
  paymentMode: "FREE" | "PAID";
  currency: string;
  ticketCategories: TicketValue[];
  paymentMethods: { name: string; accountHolder: string | null; accountNumber: string | null; instructions: string; externalUrl: string | null }[];
};
type Category = { id: string; name: string };

function localValue(date: Date | null | undefined) {
  if (!date) return "";
  const shifted = new Date(date.getTime() + 3 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 16);
}

export default function AdminEventForm({ categories, initial, error }: { categories: Category[]; initial?: EventValue; error?: string }) {
  const [paymentMode, setPaymentMode] = useState<"FREE" | "PAID">(initial?.paymentMode || "FREE");
  const [tickets, setTickets] = useState<TicketValue[]>(initial?.ticketCategories?.length ? initial.ticketCategories : [{ name: "General admission", description: "", price: 0, capacity: 1 }]);
  const method = initial?.paymentMethods[0];
  const messages: Record<string, string> = {
    invalid: "Check the event information and try again.",
    tickets: "Add between 1 and 10 valid ticket types.",
    "free-price": "Every free event ticket must have a price of zero.",
    "paid-price": "Paid event ticket prices must be greater than zero.",
    payment: "Paid events need a provider, account holder, account number, and clear payment instructions.",
    "payment-url": "Enter a valid payment provider URL.",
    dates: "Check the booking window and event dates. Booking must close before the event starts.",
  };

  function updateTicket(index: number, field: keyof TicketValue, value: string) {
    setTickets(current => current.map((ticket, i) => {
      if (i !== index) return ticket;
      const next = { ...ticket, [field]: field === "price" || field === "capacity" ? Number(value) : value };
      return next;
    }));
  }

  return <form action={savePlatformEvent} className="mt-6 space-y-6 rounded-3xl border border-[var(--line)] bg-white p-5 md:p-8">
    {initial && <input type="hidden" name="eventId" value={initial.id} />}
    <section className="space-y-4">
      <h2 className="serif text-2xl text-[var(--deep)]">Event information</h2>
      <label className="block text-sm font-semibold">Event title<input name="name" required minLength={4} maxLength={140} defaultValue={initial?.name} className="mt-1.5 h-11 w-full rounded-xl border border-[var(--line)] px-3 font-normal"/></label>
      <label className="block text-sm font-semibold">Description<textarea name="description" required minLength={20} maxLength={10000} rows={5} defaultValue={initial?.description} className="mt-1.5 w-full rounded-xl border border-[var(--line)] px-3 py-2 font-normal"/></label>
      <label className="block text-sm font-semibold">Cover image<input name="poster" type="file" accept="image/jpeg,image/png,image/webp" className="mt-1.5 block w-full text-sm font-normal file:mr-3 file:rounded-lg file:border-0 file:bg-[#edf5ef] file:px-3 file:py-2"/><span className="mt-1 block text-xs font-normal text-[var(--muted)]">Optional JPG, PNG, or WebP image up to 5 MB.</span></label>
      <label className="block text-sm font-semibold">Category<select name="categoryId" required defaultValue={initial?.categoryId || categories[0]?.id} className="mt-1.5 h-11 w-full rounded-xl border border-[var(--line)] bg-white px-3 font-normal">{categories.map(category=><option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="venue" label="Venue" required defaultValue={initial?.venue || ""}/>
        <Field name="city" label="City" required defaultValue={initial?.city || ""}/>
      </div>
      <Field name="address" label="Street address" defaultValue={initial?.address || ""}/>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="startsAt" label="Event date and start time (Addis Ababa time)" type="datetime-local" required defaultValue={localValue(initial?.startsAt)}/>
        <Field name="endsAt" label="End date and time (optional)" type="datetime-local" defaultValue={localValue(initial?.endsAt)}/>
        <Field name="registrationOpensAt" label="Booking opens (optional)" type="datetime-local" defaultValue={localValue(initial?.registrationOpensAt)}/>
        <Field name="registrationDeadline" label="Booking closes" type="datetime-local" required defaultValue={localValue(initial?.registrationDeadline)}/>
        <Field name="maxTicketsPerUser" label="Maximum tickets per user" type="number" required min={1} max={100} defaultValue={initial?.maxTicketsPerUser || 10}/>
        <Field name="contactInfo" label="Event contact information" maxLength={250} defaultValue={initial?.contactInfo || ""}/>
      </div>
    </section>

    <section className="space-y-4 border-t border-[var(--line)] pt-5">
      <h2 className="serif text-2xl text-[var(--deep)]">Tickets and payment</h2>
      <label className="block text-sm font-semibold">Event type<select name="paymentMode" value={paymentMode} onChange={event=>{const next=event.target.value as "FREE"|"PAID";setPaymentMode(next);if(next==="FREE")setTickets(current=>current.map(ticket=>({...ticket,price:0})))}} className="mt-1.5 h-11 w-full rounded-xl border border-[var(--line)] bg-white px-3 font-normal"><option value="FREE">Free event</option><option value="PAID">Paid event</option></select></label>
      <label className="block text-sm font-semibold">Currency<select name="currency" defaultValue={initial?.currency || "ETB"} className="mt-1.5 h-11 w-full rounded-xl border border-[var(--line)] bg-white px-3 font-normal"><option value="ETB">ETB — Ethiopian birr</option><option value="USD">USD — US dollar</option><option value="EUR">EUR — Euro</option><option value="GBP">GBP — Pound sterling</option></select></label>
      <div className="flex items-end justify-between gap-3"><div><h3 className="font-semibold text-[var(--deep)]">Ticket types</h3><p className="mt-1 text-xs text-[var(--muted)]">Capacity is set for each ticket type. Prices are enforced on the server.</p></div><button type="button" disabled={tickets.length>=10} onClick={()=>setTickets(current=>[...current,{name:"",description:"",price:paymentMode==="FREE"?0:1,capacity:1}])} className="shrink-0 rounded-lg border border-[var(--forest)] px-3 py-2 text-xs font-semibold text-[var(--forest)] disabled:opacity-50">Add ticket type</button></div>
      {tickets.map((ticket,index)=><fieldset key={index} className="grid gap-3 rounded-2xl bg-[#f7f8f5] p-4 sm:grid-cols-2"><legend className="px-1 text-xs font-bold text-[var(--forest)]">Ticket {index+1}</legend>
        <label className="text-sm font-semibold">Ticket name<input name="ticketName" required minLength={2} maxLength={80} value={ticket.name} onChange={event=>updateTicket(index,"name",event.target.value)} className="mt-1 block h-10 w-full rounded-lg border border-[var(--line)] px-3 font-normal"/></label>
        <label className="text-sm font-semibold">Price<input name="ticketPrice" required type="number" min={paymentMode==="FREE"?0:"0.01"} step="0.01" value={paymentMode==="FREE"?0:ticket.price} readOnly={paymentMode==="FREE"} onChange={event=>updateTicket(index,"price",event.target.value)} className="mt-1 block h-10 w-full rounded-lg border border-[var(--line)] px-3 font-normal"/></label>
        <label className="text-sm font-semibold">Available quantity<input name="ticketCapacity" required type="number" min={1} max={100000} step={1} value={ticket.capacity} onChange={event=>updateTicket(index,"capacity",event.target.value)} className="mt-1 block h-10 w-full rounded-lg border border-[var(--line)] px-3 font-normal"/></label>
        <label className="text-sm font-semibold">Ticket notes<textarea name="ticketDescription" maxLength={500} value={ticket.description||""} onChange={event=>updateTicket(index,"description",event.target.value)} className="mt-1 block min-h-10 w-full rounded-lg border border-[var(--line)] px-3 py-2 font-normal"/></label>
        {tickets.length>1&&<button type="button" onClick={()=>setTickets(current=>current.filter((_,i)=>i!==index))} className="justify-self-start text-xs font-semibold text-[#a64239]">Remove ticket type</button>}
      </fieldset>)}
      {paymentMode==="PAID"&&<div className="space-y-4 rounded-2xl border border-[var(--gold)] bg-[#fffaf0] p-4">
        <h3 className="font-semibold text-[var(--deep)]">Receiving account for this event</h3>
        <p className="text-sm text-[var(--muted)]">These details are attached only to this event. Changing them will not alter the saved destination for existing bookings or submitted proofs.</p>
        <div className="grid gap-3 sm:grid-cols-2"><Field name="paymentProvider" label="Bank or payment provider" required defaultValue={method?.name||""}/><Field name="accountHolder" label="Account holder name" required defaultValue={method?.accountHolder||""}/><Field name="accountNumber" label="Account number" required defaultValue={method?.accountNumber||""}/><Field name="externalUrl" label="Payment provider link (optional)" type="url" defaultValue={method?.externalUrl||""}/></div>
        <label className="block text-sm font-semibold">Payment instructions<textarea name="paymentInstructions" required minLength={10} maxLength={2000} rows={4} defaultValue={method?.instructions||""} className="mt-1.5 w-full rounded-xl border border-[var(--line)] px-3 py-2 font-normal"/></label>
      </div>}
      <label className="block text-sm font-semibold">Additional event instructions (optional)<textarea name="terms" maxLength={5000} rows={3} defaultValue={initial?.terms||""} className="mt-1.5 w-full rounded-xl border border-[var(--line)] px-3 py-2 font-normal"/></label>
    </section>

    {error&&<p role="alert" className="rounded-xl bg-[#fbe8e5] p-3 text-sm text-[#a64239]">{messages[error]||"The event could not be saved. Check the information and try again."}</p>}
    <div className="flex flex-wrap gap-3 border-t border-[var(--line)] pt-5">
      <button name="intent" value="DRAFT" className="rounded-xl border border-[var(--line)] px-5 py-3 text-sm font-semibold text-[var(--deep)]">Save as draft</button>
      <button name="intent" value="PREVIEW" className="rounded-xl border border-[var(--forest)] px-5 py-3 text-sm font-semibold text-[var(--forest)]">Save and preview</button>
      <button name="intent" value="PUBLISH" className="rounded-xl bg-[var(--forest)] px-5 py-3 text-sm font-semibold text-white">Publish event</button>
    </div>
    <p className="text-xs leading-5 text-[var(--muted)]">Event times are entered and shown in East Africa Time (UTC+3). Publishing makes the event visible to users.</p>
    <Link href="/admin/events" className="inline-block text-sm font-semibold text-[var(--forest)]">Cancel</Link>
  </form>;
}

function Field(props: React.InputHTMLAttributes<HTMLInputElement> & { name: string; label: string }) {
  const { name,label,...input }=props;
  return <label className="block text-sm font-semibold">{label}<input name={name} {...input} className="mt-1.5 h-11 w-full rounded-xl border border-[var(--line)] px-3 font-normal"/></label>;
}

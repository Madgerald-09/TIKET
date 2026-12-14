import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSystemAdministrator } from "@/lib/authorization";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function PlatformPaymentSettingsPage() {
  try { await requireSystemAdministrator(); } catch { redirect("/login"); }
  const events = await prisma.event.findMany({
    where: { organizationId: PLATFORM_ORGANIZATION_ID, paymentMode: "PAID" },
    include: { paymentMethods: { where: { eventId: { not: null } }, orderBy: { createdAt: "asc" } } },
    orderBy: { name: "asc" },
  });
  return <main className="mx-auto min-h-screen max-w-5xl px-5 py-8 md:py-12">
    <Link href="/admin" className="text-sm font-semibold text-[var(--forest)]">← Administration</Link>
    <p className="mt-8 text-xs font-bold tracking-[.18em] text-[var(--forest)]">PLATFORM PAYMENTS</p>
    <h1 className="serif mt-2 text-4xl text-[var(--deep)]">Event payment settings</h1>
    <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted)]">Each paid event has its own receiving account. Editing an account preserves the destination saved for existing bookings and payment submissions.</p>
    <div className="mt-6 space-y-4">{events.map(event=><article key={event.id} className="rounded-2xl border border-[var(--line)] bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="serif text-xl text-[var(--deep)]">{event.name}</h2><p className="mt-1 text-sm text-[var(--muted)]">{event.currency} · {event.status.replaceAll("_"," ")}</p></div><Link href={"/admin/events/"+event.id+"/edit"} className="rounded-lg border border-[var(--line)] px-3 py-2 text-sm font-semibold text-[var(--forest)]">Edit payment details</Link></div>
      {event.paymentMethods.length?<div className="mt-4 grid gap-4 border-t border-[var(--line)] pt-4 text-sm sm:grid-cols-2"><div><p className="text-xs font-semibold text-[var(--muted)]">Provider</p><p className="mt-1 font-semibold text-[var(--deep)]">{event.paymentMethods[0].name}</p></div><div><p className="text-xs font-semibold text-[var(--muted)]">Account holder</p><p className="mt-1 text-[var(--deep)]">{event.paymentMethods[0].accountHolder||"Not set"}</p></div><div><p className="text-xs font-semibold text-[var(--muted)]">Account number</p><p className="mt-1 font-mono text-[var(--deep)]">{event.paymentMethods[0].accountNumber||"Not set"}</p></div><div><p className="text-xs font-semibold text-[var(--muted)]">Payment instructions</p><p className="mt-1 whitespace-pre-wrap text-[var(--deep)]">{event.paymentMethods[0].instructions}</p></div></div>:<p className="mt-4 rounded-xl bg-[#fff4d7] p-3 text-sm text-[#755913]">This paid event has no payment destination configured.</p>}
    </article>)}{!events.length&&<p className="rounded-2xl border border-dashed border-[var(--line)] bg-white p-10 text-center text-sm text-[var(--muted)]">Create a paid event to configure its payment destination.</p>}</div>
  </main>;
}

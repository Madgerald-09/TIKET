import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { CalendarDays, MapPin, Ticket } from "lucide-react";
import { requireSystemAdministrator } from "@/lib/authorization";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function PreviewPlatformEventPage({ params }: { params: Promise<{ eventId: string }> }) {
  try { await requireSystemAdministrator(); } catch { redirect("/login"); }
  const { eventId } = await params;
  const event = await prisma.event.findFirst({
    where: { id: eventId, organizationId: PLATFORM_ORGANIZATION_ID },
    include: { category: { select: { name: true } }, ticketCategories: { where: { active: true }, orderBy: { price: "asc" } }, paymentMethods: { where: { active: true } } },
  });
  if (!event) notFound();
  return <main className="mx-auto min-h-screen max-w-5xl px-5 py-8 md:py-12">
    <div className="flex flex-wrap items-center justify-between gap-3"><Link href="/admin/events" className="text-sm font-semibold text-[var(--forest)]">← Events</Link><Link href={"/admin/events/"+event.id+"/edit"} className="rounded-lg bg-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-white">Edit event</Link></div>
    <p className="mt-7 text-xs font-bold tracking-[.18em] text-[var(--forest)]">ADMIN PREVIEW · {event.status.replaceAll("_"," ")}</p>
    {event.posterKey&&<div className="relative mt-4 h-56 overflow-hidden rounded-3xl bg-[#e8eee8] sm:h-80"><Image src={"/api/events/"+encodeURIComponent(event.slug)+"/assets/poster?preview=1"} alt="" fill unoptimized sizes="100vw" className="object-cover"/></div>}
    <section className="mt-5 rounded-3xl bg-[var(--deep)] p-7 text-white md:p-10"><span className="rounded-full bg-white/10 px-3 py-1 text-xs">{event.category.name}</span><h1 className="serif mt-5 text-4xl md:text-5xl">{event.name}</h1><div className="mt-6 flex flex-wrap gap-x-6 gap-y-3 text-sm text-white/80"><span className="inline-flex items-center gap-2"><CalendarDays size={16}/>{event.startsAt.toLocaleString("am-ET",{dateStyle:"long",timeStyle:"short",timeZone:"Africa/Addis_Ababa"})}</span><span className="inline-flex items-center gap-2"><MapPin size={16}/>{[event.venue,event.city,event.address].filter(Boolean).join(", ")||event.location}</span><span className="inline-flex items-center gap-2"><Ticket size={16}/>{event.capacity} tickets</span></div></section>
    <div className="mt-7 grid gap-6 md:grid-cols-[1fr_320px]"><article><h2 className="serif text-2xl text-[var(--deep)]">About this event</h2><p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-[var(--muted)]">{event.description}</p>{event.terms&&<section className="mt-6"><h3 className="serif text-xl text-[var(--deep)]">Additional instructions</h3><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[var(--muted)]">{event.terms}</p></section>}</article>
      <aside className="h-fit rounded-2xl border border-[var(--line)] bg-white p-5"><h2 className="serif text-xl text-[var(--deep)]">{event.paymentMode==="FREE"?"Free event":"Tickets"}</h2><div className="mt-3 divide-y divide-[var(--line)]">{event.ticketCategories.map(ticket=><div key={ticket.id} className="flex justify-between gap-3 py-3 text-sm"><span>{ticket.name} · {ticket.capacity} places</span><b>{event.paymentMode==="FREE"?"Free":event.currency+" "+Number(ticket.price).toLocaleString()}</b></div>)}</div>{event.paymentMode==="PAID"&&event.paymentMethods[0]&&<section className="mt-4 border-t border-[var(--line)] pt-4 text-sm"><h3 className="font-semibold">Receiving account</h3><p className="mt-2">{event.paymentMethods[0].name} · {event.paymentMethods[0].accountHolder}</p><p className="mt-1 font-mono">{event.paymentMethods[0].accountNumber}</p><p className="mt-2 whitespace-pre-wrap text-[var(--muted)]">{event.paymentMethods[0].instructions}</p></section>}</aside>
    </div>
  </main>;
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarDays, MapPin, Plus, Ticket, Eye, Pencil, Send, Archive, FileSpreadsheet, FileText } from "lucide-react";
import { requireSystemAdministrator } from "@/lib/authorization";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";
import { prisma } from "@/lib/prisma";
import { updatePlatformEventStatus } from "./actions";

export const dynamic = "force-dynamic";

export default async function PlatformEventsPage({ searchParams }: { searchParams: Promise<{ type?: string; notice?: string }> }) {
  try { await requireSystemAdministrator(); } catch { redirect("/login"); }
  const { type = "all", notice } = await searchParams;
  const categoryName = type === "trips" ? { contains: "trip", mode: "insensitive" as const } : type === "charity" ? { contains: "charity", mode: "insensitive" as const } : undefined;
  const events = await prisma.event.findMany({
    where: { organizationId: PLATFORM_ORGANIZATION_ID, ...(categoryName ? { category: { name: categoryName } } : {}) },
    include: { category: { select: { name: true } }, ticketCategories: { where: { active: true }, orderBy: { price: "asc" }, take: 1 } },
    orderBy: [{ startsAt: "desc" }, { createdAt: "desc" }],
    take: 200,
  });
  const links = [["all", "All events"], ["trips", "Trips"], ["charity", "Charity"]] as const;
  return <main className="mx-auto min-h-screen max-w-6xl px-5 py-8 md:py-12">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><Link href="/admin" className="text-sm font-semibold text-[var(--forest)]">← Administration</Link><p className="mt-7 text-xs font-bold tracking-[.18em] text-[var(--forest)]">PLATFORM MANAGEMENT</p><h1 className="serif mt-2 text-4xl text-[var(--deep)]">Events</h1></div>
      <Link href="/admin/events/new" className="inline-flex items-center gap-2 rounded-xl bg-[var(--forest)] px-4 py-3 text-sm font-semibold text-white"><Plus size={17}/>Create event</Link>
    </header>
    {notice && <p role="status" className="mt-5 rounded-xl bg-[#e6f3e8] p-3 text-sm text-[#287044]">Event changes saved.</p>}
    <nav className="mt-6 flex gap-2 overflow-x-auto">{links.map(([key,label])=><Link key={key} href={key==="all"?"/admin/events":"/admin/events?type="+key} aria-current={type===key?"page":undefined} className={"shrink-0 rounded-full px-4 py-2 text-sm font-semibold "+(type===key?"bg-[var(--deep)] text-white":"border border-[var(--line)] bg-white text-[var(--deep)]")}>{label}</Link>)}</nav>
    <section className="mt-6 grid gap-4">
      {events.map(event=><article key={event.id} className="rounded-2xl border border-[var(--line)] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div><div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-[#edf5ef] px-3 py-1 text-xs font-semibold text-[var(--forest)]">{event.category.name}</span><span className="rounded-full bg-[#f5f2e9] px-3 py-1 text-xs font-bold text-[var(--deep)]">{event.archivedAt?"ARCHIVED":event.status.replaceAll("_"," ")}</span></div><h2 className="serif mt-2 text-2xl text-[var(--deep)]">{event.name}</h2><p className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm text-[var(--muted)]"><span className="inline-flex items-center gap-2"><CalendarDays size={15}/>{event.startsAt.toLocaleString("en", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Addis_Ababa" })}</span><span className="inline-flex items-center gap-2"><MapPin size={15}/>{event.city || event.location}</span><span className="inline-flex items-center gap-2"><Ticket size={15}/>{event.capacity.toLocaleString()} places</span></p><p className="mt-2 text-sm font-semibold text-[var(--forest)]">{event.paymentMode==="FREE"?"Free":Number(event.ticketCategories[0]?.price||0)===0?"Free & paid options":(event.currency+" "+Number(event.ticketCategories[0]?.price||0).toLocaleString())}</p></div>
          <div className="flex flex-wrap gap-2">
            <Link href={"/admin/events/"+event.id+"/preview"} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold text-[var(--deep)]"><Eye size={14}/>Preview</Link>
            <Link href={"/admin/events/"+event.id+"/edit"} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold text-[var(--deep)]"><Pencil size={14}/>Edit</Link>
            <Link href={`/admin/events/${event.id}/tickets`} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold text-[var(--deep)]"><Ticket size={14}/>Print paid tickets</Link>
            <a href={`/api/admin/events/${event.id}/attendees?format=xlsx&language=en`} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold text-[var(--deep)]"><FileSpreadsheet size={14}/>Excel · English</a>
            <a href={`/api/admin/events/${event.id}/attendees?format=xlsx&language=am`} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold text-[var(--deep)]"><FileSpreadsheet size={14}/>Excel · አማርኛ</a>
            <a href={`/api/admin/events/${event.id}/attendees?format=pdf&language=en`} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold text-[var(--deep)]"><FileText size={14}/>PDF · English</a>
            <a href={`/api/admin/events/${event.id}/attendees?format=pdf&language=am`} className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold text-[var(--deep)]"><FileText size={14}/>PDF · አማርኛ</a>
            {!event.archivedAt&&<form action={updatePlatformEventStatus}><input type="hidden" name="eventId" value={event.id}/><input type="hidden" name="command" value={event.status==="PUBLISHED"?"UNPUBLISH":"PUBLISH"}/><button className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--forest)] px-3 py-2 text-xs font-semibold text-white"><Send size={14}/>{event.status==="PUBLISHED"?"Unpublish":"Publish"}</button></form>}
            {!event.archivedAt&&<form action={updatePlatformEventStatus}><input type="hidden" name="eventId" value={event.id}/><input type="hidden" name="command" value="ARCHIVE"/><button className="inline-flex items-center gap-1.5 rounded-lg border border-[#e7c8c5] px-3 py-2 text-xs font-semibold text-[#a64239]"><Archive size={14}/>Archive</button></form>}
          </div>
        </div>
      </article>)}
      {!events.length&&<div className="rounded-3xl border border-dashed border-[var(--line)] bg-white p-12 text-center"><h2 className="serif text-2xl text-[var(--deep)]">No events in this view</h2><p className="mt-2 text-sm text-[var(--muted)]">Create an event to start publishing experiences.</p><Link href="/admin/events/new" className="mt-5 inline-block rounded-xl bg-[var(--forest)] px-5 py-3 text-sm font-semibold text-white">Create event</Link></div>}
    </section>
  </main>;
}

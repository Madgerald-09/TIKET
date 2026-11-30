import Link from "next/link";
import { CalendarDays, MapPin, ShieldCheck, TicketCheck } from "lucide-react";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const events = await prisma.event.findMany({
    where: { status: "PUBLISHED", organization: { status: "VERIFIED" }, startsAt: { gte: new Date() } },
    include: { organization: { select: { name: true, slug: true, logoKey: true } }, category: { select: { name: true } }, ticketCategories: { where: { active: true }, orderBy: { price: "asc" }, take: 1 } },
    orderBy: { startsAt: "asc" },
    take: 9,
  });

  return <>
    <header className="sticky top-0 z-20 border-b border-[#edf0eb] bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center gap-8 px-5">
        <Link href="/" className="flex items-center gap-2.5 text-xl font-bold tracking-tight text-[var(--deep)]"><span className="grid size-9 place-items-center rounded-xl bg-[var(--deep)] font-serif text-xl text-[var(--gold)]">T</span>TIKÉT</Link>
        <nav className="hidden items-center gap-7 text-sm text-[#59645e] md:flex"><a href="#events">Discover events</a><a href="#about">About</a></nav>
        <div className="ml-auto flex items-center gap-3"><Link href="/login" className="rounded-lg border border-[#d8ded8] px-4 py-2.5 text-sm font-semibold text-[var(--deep)]">Sign in</Link><Link href="/register" className="rounded-lg bg-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-white">Organize an event</Link></div>
      </div>
    </header>
    <main className="mx-auto max-w-7xl px-5">
      <section className="relative mt-6 overflow-hidden rounded-2xl bg-[var(--deep)] px-7 py-12 text-white md:min-h-[420px] md:px-14 md:py-16">
        <div className="absolute inset-y-0 right-0 hidden w-[37%] opacity-25 md:block" style={{ backgroundImage: "radial-gradient(var(--gold) 1.4px,transparent 1.6px)", backgroundSize: "22px 22px" }} />
        <div className="relative max-w-xl"><p className="text-xs font-bold tracking-[.2em] text-[var(--gold)]">ETHIOPIAN EVENTS, TOGETHER</p><h1 className="serif mt-5 text-5xl leading-[1.08] tracking-tight md:text-6xl">Discover.<br />Register.<br />Experience.</h1><p className="mt-5 max-w-lg text-base leading-7 text-[#d5e2dc]">Explore church trips, spiritual gatherings, conferences, and meaningful events across Ethiopia. Register easily and receive your digital ticket.</p><a href="#events" className="mt-7 inline-flex rounded-lg bg-[var(--gold)] px-5 py-3 font-semibold text-[#073d36]">Explore events <span className="ml-3">→</span></a></div>
        <div className="serif absolute right-[12%] top-1/2 hidden size-52 -translate-y-1/2 place-items-center rounded-full border border-[var(--gold)] text-7xl text-[var(--gold)] shadow-[0_0_0_16px_#f4c54212,0_0_0_38px_#f4c5420a] lg:grid">✥</div>
      </section>
      <section id="events" className="py-12"><p className="text-[11px] font-bold tracking-[.2em] text-[var(--forest)]">GATHER WITH PURPOSE</p><div className="mt-2 flex items-end justify-between"><h2 className="serif text-3xl text-[var(--deep)]">Upcoming events</h2><p className="hidden text-sm text-[var(--muted)] sm:block">Meaningful ways to gather</p></div>
        {events.length ? <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">{events.map(event => <article key={event.id} className="overflow-hidden rounded-xl border border-[var(--line)] bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg"><div className="relative flex h-40 items-end overflow-hidden bg-gradient-to-br from-[#174a40] to-[#236c4d] p-4 text-white"><div className="absolute inset-0 opacity-40" style={{ backgroundImage: "repeating-linear-gradient(135deg,transparent 0 20px,#f4c5422c 21px 23px,transparent 24px 42px)" }} /><div className="relative rounded bg-[#073d36d9] px-2 py-1 text-[10px] uppercase tracking-wider">{event.category.name}</div><span className="serif absolute right-8 top-6 text-5xl text-[var(--gold)]">✥</span></div><div className="p-4"><p className="text-xs text-[var(--forest)]">{event.organization.name}</p><h3 className="serif mt-1 text-xl font-semibold text-[var(--deep)]">{event.name}</h3><p className="mt-3 flex items-center gap-2 text-xs text-[#707b74]"><CalendarDays size={14} />{event.startsAt.toLocaleDateString("en", { dateStyle: "medium" })}</p><p className="mt-2 flex items-center gap-2 text-xs text-[#707b74]"><MapPin size={14} />{event.location}</p><div className="mt-4 flex items-center justify-between border-t border-[#edf0eb] pt-3"><span className="font-bold text-[var(--forest)]">{event.ticketCategories[0] ? `ETB ${Number(event.ticketCategories[0].price).toLocaleString()}` : "Free"}<small className="font-normal text-[var(--muted)]"> / person</small></span><Link href={`/events/${event.slug}`} className="rounded-lg bg-[var(--forest)] px-3 py-2 text-xs font-semibold text-white">View event</Link></div></div></article>)}</div> : <div className="mt-6 rounded-xl border border-dashed border-[#cfd8d0] bg-white p-10 text-center"><TicketCheck className="mx-auto text-[var(--forest)]"/><h3 className="serif mt-3 text-xl text-[var(--deep)]">The next gathering is on its way</h3><p className="mt-2 text-sm text-[var(--muted)]">Approved events will appear here as organizations publish them.</p></div>}
      </section>
      <section id="about" className="mb-12 grid gap-5 rounded-xl bg-[#f0eee5] p-6 md:grid-cols-3 md:p-8">{[[ShieldCheck,"Trusted payment review","Receipts are reviewed manually by an authorized organizer."],[CalendarDays,"Simple registration","Find a gathering and reserve a place for each attendee."],[TicketCheck,"One ticket, easy entry","Approved tickets include an individual QR code."]].map(([Icon,title,description])=>{const I=Icon as typeof ShieldCheck;return <div key={String(title)} className="flex gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-[var(--forest)]"><I size={20}/></span><div><b className="text-sm text-[var(--deep)]">{String(title)}</b><p className="mt-1 text-xs text-[var(--muted)]">{String(description)}</p></div></div>})}</section>
    </main>
    <footer className="bg-[#062f2c] py-8 text-white"><div className="mx-auto flex max-w-7xl flex-col justify-between gap-3 px-5 text-sm sm:flex-row"><span className="font-bold">TIKÉT · Your Journey. Your Event. Your Ticket.</span><span className="text-[#a9bbb3]">Ethiopian heritage × modern technology</span></div></footer>
  </>;
}

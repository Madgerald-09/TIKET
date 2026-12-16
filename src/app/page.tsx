import Link from "next/link";
import Image from "next/image";
import { CalendarDays, MapPin, ShieldCheck, TicketCheck } from "lucide-react";
import { prisma } from "@/lib/prisma";
import SiteNav from "./site-nav";
import { resolveLocale } from "@/lib/locale";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";
import LanguageSelector from "./language-selector";

export const dynamic = "force-dynamic";

type HomeSearch = { q?: string; location?: string; category?: string; date?: string };

export default async function HomePage({ searchParams }: { searchParams: Promise<HomeSearch> }) {
  const filters = await searchParams;
  const search = filters.q?.trim();
  const location = filters.location?.trim();
  const category = filters.category?.trim();
  const date = filters.date && /^\d{4}-\d{2}-\d{2}$/.test(filters.date) ? new Date(`${filters.date}T00:00:00`) : null;
  const now = new Date();
  const isAmharic = (await resolveLocale()) === "am";
  const [events, categories] = await Promise.all([prisma.event.findMany({
    where: {
      status: "PUBLISHED",
      organizationId: PLATFORM_ORGANIZATION_ID,
      archivedAt: null,
      ...(date && date > now
        ? { startsAt: { gte: date } }
        : { OR: [
          { startsAt: { gte: now } },
          { AND: [{ startsAt: { lt: now } }, { endsAt: { gt: now } }, { registrationDeadline: { gt: now } }] },
        ] }),
      ...(search ? { name: { contains: search, mode: "insensitive" as const } } : {}),
      ...(location ? { location: { contains: location, mode: "insensitive" as const } } : {}),
      ...(category ? { category: { name: { contains: category, mode: "insensitive" as const } } } : {}),
    },
    include: { category: { select: { name: true } }, ticketCategories: { where: { active: true }, orderBy: { price: "asc" }, take: 1 } },
    orderBy: { startsAt: "asc" },
    take: 30,
  }), prisma.eventCategory.findMany({ where: { isSystem: true, active: true }, orderBy: { name: "asc" }, select: { name: true } })]);
  const featuredEvents = events.slice(0, 3);

  return <>
    <header className="sticky top-0 z-20 border-b border-[#edf0eb] bg-white shadow-[0_1px_14px_rgba(7,61,54,0.06)]">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center gap-8 px-5">
        <Link href="/" className="flex max-w-[58%] items-center gap-2.5 font-bold leading-[1.25] text-[var(--deep)] sm:max-w-[48%] lg:max-w-[38rem]">
          <Image src="/church-logo.png" alt="" width={48} height={48} className="size-11 shrink-0 rounded-full" />
          <span className="line-clamp-2 text-sm sm:text-base lg:text-lg">የደብረ ምጥማቅ ቅዱስ ፊልጶስ ካትድራል ክብረ ሃይማኖት ሰንበት ትምህርት ቤት</span>
        </Link>
        <nav className="hidden items-center gap-5 text-sm text-[#59645e] lg:flex"><a href="#events">{isAmharic ? "ክስተቶች" : "Events"}</a><Link href="/trips">{isAmharic ? "ጉዞዎች" : "Trips"}</Link><Link href="/charity">{isAmharic ? "በጎ አድራጎት" : "Charity"}</Link><a href="#about">{isAmharic ? "ስለ እኛ" : "About"}</a><Link href="/help">{isAmharic ? "እገዛ" : "Help"}</Link><LanguageSelector locale={isAmharic ? "am" : "en"} compact/></nav><SiteNav isAmharic={isAmharic} />
      </div>
    </header>
    <main className="mx-auto max-w-7xl px-5">
      <section className="relative mt-6 overflow-hidden rounded-2xl bg-[var(--deep)] px-7 py-12 text-white md:min-h-[420px] md:px-14 md:py-16">
        <div className="absolute inset-y-0 right-0 hidden w-[37%] opacity-25 md:block" style={{ backgroundImage: "radial-gradient(var(--gold) 1.4px,transparent 1.6px)", backgroundSize: "22px 22px" }} />
        <div className="relative max-w-xl"><p className="text-xs font-bold tracking-[.2em] text-[var(--gold)]">{isAmharic ? "የኢትዮጵያ ክስተቶች" : "ETHIOPIAN EVENTS, TOGETHER"}</p><h1 className="serif mt-5 text-5xl leading-[1.08] tracking-tight md:text-6xl">{isAmharic ? <>ይወቁ።<br />ይመዝገቡ።<br />ይሳተፉ።</> : <>Discover.<br />Register.<br />Experience.</>}</h1><p className="mt-5 max-w-lg text-base leading-7 text-[#d5e2dc]">{isAmharic ? "በኢትዮጵያ ያሉ የቤተክርስቲያን ጉዞዎችን፣ መንፈሳዊ ስብሰባዎችን እና ኮንፈረንሶችን ይመልከቱ።" : "Explore church trips, spiritual gatherings, conferences, and meaningful events across Ethiopia. Register easily and receive your digital ticket."}</p><a href="#events" className="mt-7 inline-flex rounded-lg bg-[var(--gold)] px-5 py-3 font-semibold text-[#073d36]">{isAmharic ? "ክስተቶችን ይመልከቱ" : "Explore events"}<span className="ml-3">→</span></a></div>
        <div className="serif absolute right-[12%] top-1/2 hidden size-52 -translate-y-1/2 place-items-center rounded-full border border-[var(--gold)] text-7xl text-[var(--gold)] shadow-[0_0_0_16px_#f4c54212,0_0_0_38px_#f4c5420a] lg:grid">✥</div>
      </section>
      <section id="events" className="py-12"><p className="text-[11px] font-bold tracking-[.2em] text-[var(--forest)]">GATHER WITH PURPOSE</p><div className="mt-2 flex items-end justify-between"><h2 className="serif text-3xl text-[var(--deep)]">Featured and upcoming events</h2><p className="hidden text-sm text-[var(--muted)] sm:block">Meaningful ways to gather</p></div>{featuredEvents.length > 0 && <div className="mt-5 grid gap-3 md:grid-cols-3">{featuredEvents.map(event => <Link key={event.id} href={`/events/${event.slug}`} className="rounded-xl border border-[var(--gold)] bg-[#fff9e7] p-4"><span className="text-[10px] font-bold uppercase tracking-wider text-[#866314]">Featured</span><b className="mt-2 block text-lg text-[var(--deep)]">{event.name}</b><span className="mt-1 block text-xs text-[var(--muted)]">{event.location} · {event.startsAt.toLocaleDateString("en", { dateStyle: "medium" })}</span></Link>)}</div>}<div className="mt-5 flex flex-wrap gap-2"><Link href="/#events" className="rounded-full bg-[var(--deep)] px-3 py-1.5 text-xs font-semibold text-white">All categories</Link>{categories.map(item=><Link key={item.name} href={`/?category=${encodeURIComponent(item.name)}#events`} className="rounded-full border border-[#d8ded8] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--deep)]">{item.name}</Link>)}</div>
        <form action="/" method="get" className="mt-5 grid gap-3 rounded-xl border border-[var(--line)] bg-white p-4 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_auto_auto]">
          <label className="text-xs font-semibold text-[#59645e]">Event name<input name="q" defaultValue={filters.q} placeholder="Search events" className="mt-1 block h-10 w-full rounded-lg border border-[#dce2dc] px-3 text-sm font-normal outline-none focus:border-[var(--forest)]" /></label>
          <label className="text-xs font-semibold text-[#59645e]">Location<input name="location" defaultValue={filters.location} placeholder="City or venue" className="mt-1 block h-10 w-full rounded-lg border border-[#dce2dc] px-3 text-sm font-normal outline-none focus:border-[var(--forest)]" /></label>
          <label className="text-xs font-semibold text-[#59645e]">Category<input name="category" defaultValue={filters.category} placeholder="Trips, retreats…" className="mt-1 block h-10 w-full rounded-lg border border-[#dce2dc] px-3 text-sm font-normal outline-none focus:border-[var(--forest)]" /></label>
          <label className="text-xs font-semibold text-[#59645e]">From date<input name="date" type="date" defaultValue={filters.date} className="mt-1 block h-10 w-full rounded-lg border border-[#dce2dc] px-3 text-sm font-normal outline-none focus:border-[var(--forest)]" /></label>
          <div className="flex items-end gap-2"><button className="h-10 rounded-lg bg-[var(--forest)] px-4 text-sm font-semibold text-white">Search</button><Link href="/#events" className="inline-flex h-10 items-center rounded-lg border border-[#d8ded8] px-3 text-sm font-semibold text-[var(--deep)]">Clear</Link></div>
        </form>
        {events.length ? <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">{events.map(event => <article key={event.id} className="overflow-hidden rounded-xl border border-[var(--line)] bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-lg"><div className="relative flex h-40 items-end overflow-hidden bg-gradient-to-br from-[#174a40] to-[#236c4d] p-4 text-white">{event.posterKey && <Image src={`/api/events/${encodeURIComponent(event.slug)}/assets/poster?v=${encodeURIComponent(event.posterKey || "")}`} alt="" fill sizes="(max-width: 1024px) 100vw, 33vw" className="object-cover" />}<div className="absolute inset-0 bg-gradient-to-t from-[#073d36b8] to-transparent" /><div className="relative rounded bg-[#073d36d9] px-2 py-1 text-[10px] uppercase tracking-wider">{event.category.name}</div>{!event.posterKey && <span className="serif absolute right-8 top-6 text-5xl text-[var(--gold)]">✥</span>}</div><div className="p-4"><p className="text-xs text-[var(--forest)]">{event.category.name}</p><h3 className="serif mt-1 text-xl font-semibold text-[var(--deep)]">{event.name}</h3><p className="mt-3 flex items-center gap-2 text-xs text-[#707b74]"><CalendarDays size={14} />{event.startsAt.toLocaleDateString(isAmharic ? "am-ET" : "en", { dateStyle: "medium" })}</p><p className="mt-2 flex items-center gap-2 text-xs text-[#707b74]"><MapPin size={14} />{event.location}</p><div className="mt-4 flex items-center justify-between border-t border-[#edf0eb] pt-3"><span className="font-bold text-[var(--forest)]">{event.paymentMode === "FREE" ? (isAmharic ? "ነፃ ዝግጅት" : "Free Event") : Number(event.ticketCategories[0]?.price || 0) === 0 ? "Free & paid options" : `${event.currency} ${Number(event.ticketCategories[0]?.price || 0).toLocaleString(isAmharic ? "am-ET" : "en")}`}<small className="font-normal text-[var(--muted)]">{isAmharic ? " / ሰው" : " / person"}</small></span><Link href={`/events/${event.slug}`} className="rounded-lg bg-[var(--forest)] px-3 py-2 text-xs font-semibold text-white">{isAmharic ? "ዝግጅቱን ይመልከቱ" : "View event"}</Link></div></div></article>)}</div> : <div className="mt-6 rounded-xl border border-dashed border-[#cfd8d0] bg-white p-10 text-center"><TicketCheck className="mx-auto text-[var(--forest)]"/><h3 className="serif mt-3 text-xl text-[var(--deep)]">{search || location || category || date ? (isAmharic ? "ምንም ዝግጅት አልተገኘም" : "No events match those filters") : (isAmharic ? "ቀጣዩ ዝግጅት በቅርቡ ይመጣል" : "The next gathering is on its way")}</h3><p className="mt-2 text-sm text-[var(--muted)]">{search || location || category || date ? (isAmharic ? "የዝግጅቱን ስም፣ ቦታ ወይም ቀን ይቀይሩ።" : "Try a different event name, location, category, or date.") : (isAmharic ? "በTIKÉT ላይ የታተሙ ዝግጅቶች እዚህ ይታያሉ።" : "Published events will appear here.")}</p></div>}
      </section>
      <section id="about" className="mb-12 grid gap-5 rounded-xl bg-[#f0eee5] p-6 md:grid-cols-3 md:p-8">{(isAmharic?[[ShieldCheck,"የታመነ የክፍያ ማረጋገጫ","የክፍያ ደረሰኞች በTIKÉT አስተዳዳሪ በእጅ ይመረመራሉ።"],[CalendarDays,"ቀላል ምዝገባ","ዝግጅት ይምረጡ እና ለተሳታፊዎች ቦታ ይያዙ።"],[TicketCheck,"ዲጂታል ቲኬት","የተረጋገጡ ቲኬቶች የግል QR ኮድ ይይዛሉ።"]]:[[ShieldCheck,"Trusted payment review","Receipts are reviewed manually by a TIKÉT administrator."],[CalendarDays,"Simple registration","Find a gathering and reserve a place for each attendee."],[TicketCheck,"One ticket, easy entry","Approved tickets include an individual QR code."]]).map(([Icon,title,description])=>{const I=Icon as typeof ShieldCheck;return <div key={String(title)} className="flex gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-[var(--forest)]"><I size={20}/></span><div><b className="text-sm text-[var(--deep)]">{String(title)}</b><p className="mt-1 text-xs text-[var(--muted)]">{String(description)}</p></div></div>})}</section>
    </main>
    <footer className="bg-[#062f2c] py-8 text-white"><div className="mx-auto flex max-w-7xl flex-col justify-between gap-3 px-5 text-sm sm:flex-row"><span className="flex items-center gap-2 font-bold"><Image src="/church-logo.png" alt="" width={36} height={36} className="size-9 rounded-full"/>TIKÉT · Your next experience starts here</span><div className="flex flex-wrap gap-5 text-[#d5e2dc]"><Link href="/#about">About</Link><Link href="/contact">Contact</Link><Link href="/help">Help & support</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></div></div></footer>
  </>;
}

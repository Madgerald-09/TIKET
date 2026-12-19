import Link from "next/link";
import Image from "next/image";
import { ArrowRight, CalendarDays, MapPin, ShieldCheck, TicketCheck } from "lucide-react";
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
    <header className="public-header sticky top-0 z-20 border-b border-[#edf0eb] bg-white shadow-[0_1px_14px_rgba(7,61,54,0.06)]">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center gap-8 px-5">
        <Link href="/" className="flex max-w-[58%] items-center gap-2.5 font-bold leading-[1.25] text-[var(--deep)] sm:max-w-[48%] lg:max-w-[38rem]">
          <Image src="/church-logo.png" alt="" width={48} height={48} className="size-11 shrink-0 rounded-full" />
          <span className="line-clamp-2 text-sm sm:text-base lg:text-lg">የደብረ ምጥማቅ ቅዱስ ፊልጶስ ካትድራል ክብረ ሃይማኖት ሰንበት ትምህርት ቤት</span>
        </Link>
        <nav className="hidden items-center gap-5 text-sm text-[#59645e] lg:flex"><a href="#events">{isAmharic ? "ክስተቶች" : "Events"}</a><Link href="/trips">{isAmharic ? "ጉዞዎች" : "Trips"}</Link><Link href="/charity">{isAmharic ? "በጎ አድራጎት" : "Charity"}</Link><a href="#about">{isAmharic ? "ስለ እኛ" : "About"}</a><Link href="/help">{isAmharic ? "እገዛ" : "Help"}</Link><LanguageSelector locale={isAmharic ? "am" : "en"} compact/></nav><SiteNav isAmharic={isAmharic} />
      </div>
    </header>
    <main className="mx-auto max-w-7xl px-5">
      <section className="home-hero mt-6">
        <div className="home-hero-copy">
          <p className="home-hero-kicker"><span aria-hidden="true">✦</span>{isAmharic ? "የኢትዮጵያ ክስተቶች" : "ETHIOPIAN EVENTS, TOGETHER"}</p>
          <h1 className="home-hero-title">{isAmharic ? <>ይወቁ።<br />ይመዝገቡ።</> : <>Find your<br/>next gathering.</>}</h1>
          <p>{isAmharic ? "በኢትዮጵያ ያሉ ጉዞዎችን፣ መንፈሳዊ ስብሰባዎችን እና ኮንፈረንሶችን ይመልከቱ።" : "Discover church trips, inspiring gatherings, and meaningful events across Ethiopia. Find your people and reserve your place in a few simple steps."}</p>
          <div className="home-hero-actions">
            <a href="#events" className="home-hero-primary">{isAmharic ? "ዝግጅቶችን ይመልከቱ" : "Explore events"}<ArrowRight size={17}/></a>
            <Link href="/bookings" className="home-hero-secondary">{isAmharic ? "ቦታ ማስያዣ ይፈልጉ" : "Find my booking"}</Link>
          </div>
        </div>
        {featuredEvents[0] ? <Link href={`/events/${featuredEvents[0].slug}`} className="hero-event-card" aria-label={`Featured event: ${featuredEvents[0].name}`}>
          <div className="hero-event-art">{featuredEvents[0].posterKey ? <Image unoptimized src={`/api/events/${encodeURIComponent(featuredEvents[0].slug)}/assets/poster?v=${encodeURIComponent(featuredEvents[0].posterKey)}`} alt="" fill sizes="(max-width: 760px) 100vw, 42vw" className="object-cover"/> : <span className="hero-event-glow"/>}</div>
          <div className="hero-event-details"><small>{isAmharic ? "ቀጣይ ዝግጅት" : "UP NEXT"}</small><h2>{featuredEvents[0].name}</h2><div className="hero-event-meta"><span><CalendarDays size={14}/>{featuredEvents[0].startsAt.toLocaleDateString(isAmharic ? "am-ET" : "en", {dateStyle:"medium",timeZone:"Africa/Addis_Ababa"})}</span><span><MapPin size={14}/>{featuredEvents[0].city || featuredEvents[0].location}</span></div></div>
        </Link> : <div className="hero-event-empty"><p>{isAmharic ? "ቀጣዩ የማይረሳ ስብሰባዎ እዚህ ይጀምራል።" : "A meaningful moment is closer than you think."}</p></div>}
      </section>
      <section id="events" className="py-12 sm:py-16"><p className="section-kicker">{isAmharic ? "በዓላማ ይሰብሰቡ" : "GATHER WITH PURPOSE"}</p><div className="mt-2 flex flex-wrap items-end justify-between gap-3"><div><h2 className="section-heading">{isAmharic ? "ልዩ እና ቀጣይ ዝግጅቶች" : "Find something to look forward to"}</h2><p className="mt-2 max-w-xl text-sm leading-6 text-[var(--muted)]">{isAmharic ? "የሚመጡ ዝግጅቶችን ይመልከቱ እና ቦታዎን በቀላሉ ይያዙ።" : "Browse upcoming gatherings, compare ticket options, and book without creating an account."}</p></div><Link href="/events" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-[var(--line)] bg-white px-4 text-sm font-bold text-[var(--deep)]">{isAmharic ? "ሁሉንም ይመልከቱ" : "View all events"}<ArrowRight size={15}/></Link></div><div className="mt-5 flex flex-wrap gap-2"><Link href="/#events" className="pill-link !border-[var(--deep)] !bg-[var(--deep)] !text-white">{isAmharic ? "ሁሉም ምድቦች" : "All categories"}</Link>{categories.map(item=><Link key={item.name} href={`/?category=${encodeURIComponent(item.name)}#events`} className="pill-link">{item.name}</Link>)}</div>
        <form action="/" method="get" className="discovery-panel mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.35fr_1fr_1fr_auto_auto]">
          <label className="text-xs font-semibold text-[#59645e]">Event name<input name="q" defaultValue={filters.q} placeholder="Search events" className="mt-1 block h-10 w-full rounded-lg border border-[#dce2dc] px-3 text-sm font-normal outline-none focus:border-[var(--forest)]" /></label>
          <label className="text-xs font-semibold text-[#59645e]">Location<input name="location" defaultValue={filters.location} placeholder="City or venue" className="mt-1 block h-10 w-full rounded-lg border border-[#dce2dc] px-3 text-sm font-normal outline-none focus:border-[var(--forest)]" /></label>
          <label className="text-xs font-semibold text-[#59645e]">Category<input name="category" defaultValue={filters.category} placeholder="Trips, retreats…" className="mt-1 block h-10 w-full rounded-lg border border-[#dce2dc] px-3 text-sm font-normal outline-none focus:border-[var(--forest)]" /></label>
          <label className="text-xs font-semibold text-[#59645e]">From date<input name="date" type="date" defaultValue={filters.date} className="mt-1 block h-10 w-full rounded-lg border border-[#dce2dc] px-3 text-sm font-normal outline-none focus:border-[var(--forest)]" /></label>
          <div className="flex items-end gap-2"><button className="h-10 rounded-lg bg-[var(--forest)] px-4 text-sm font-semibold text-white">Search</button><Link href="/#events" className="inline-flex h-10 items-center rounded-lg border border-[#d8ded8] px-3 text-sm font-semibold text-[var(--deep)]">Clear</Link></div>
        </form>
        {events.length ? <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">{events.map(event => <article key={event.id} className="event-tile"><div className="event-tile-media relative flex h-48 items-end p-4 text-white">{event.posterKey && <Image unoptimized src={`/api/events/${encodeURIComponent(event.slug)}/assets/poster?v=${encodeURIComponent(event.posterKey || "")}`} alt="" fill sizes="(max-width: 1024px) 100vw, 33vw" className="object-cover" />}<div className="absolute inset-0 bg-gradient-to-t from-[#073d36d9] to-transparent"/><div className="relative rounded-full border border-white/20 bg-[#073d36d9] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider">{event.category.name}</div>{!event.posterKey && <span className="serif absolute right-8 top-6 text-6xl text-[var(--gold)]">✥</span>}</div><div className="event-tile-body"><p className="section-kicker !text-[9px]">{event.category.name}</p><h3 className="event-tile-title">{event.name}</h3><p className="mt-3 flex items-center gap-2 text-xs text-[var(--muted)]"><CalendarDays size={14}/>{event.startsAt.toLocaleDateString(isAmharic ? "am-ET" : "en", {dateStyle:"medium",timeZone:"Africa/Addis_Ababa"})}</p><p className="mt-2 flex items-center gap-2 text-xs text-[var(--muted)]"><MapPin size={14}/>{event.city || event.location}</p><div className="mt-4 flex items-center justify-between gap-3 border-t border-[var(--line)] pt-3"><span className="font-bold text-[var(--forest)]">{event.paymentMode === "FREE" ? (isAmharic ? "ነፃ ዝግጅት" : "Free event") : Number(event.ticketCategories[0]?.price || 0) === 0 ? (isAmharic ? "ነፃ እና ክፍያ" : "Free & paid") : `${event.currency} ${Number(event.ticketCategories[0]?.price || 0).toLocaleString(isAmharic ? "am-ET" : "en")}`}<small className="ml-1 font-normal text-[var(--muted)]">{isAmharic ? " / ሰው" : " / person"}</small></span><Link href={`/events/${event.slug}`} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[var(--deep)] px-3 text-xs font-bold text-white">{isAmharic ? "ይመልከቱ" : "View event"}<ArrowRight size={14}/></Link></div></div></article>)}</div> : <div className="admin-card mt-6 border-dashed p-10 text-center"><TicketCheck className="mx-auto text-[var(--forest)]"/><h3 className="serif mt-3 text-xl text-[var(--deep)]">{search || location || category || date ? (isAmharic ? "ምንም ዝግጅት አልተገኘም" : "No events match those filters") : (isAmharic ? "ቀጣዩ ዝግጅት በቅርቡ ይመጣል" : "The next gathering is on its way")}</h3><p className="mt-2 text-sm text-[var(--muted)]">{search || location || category || date ? (isAmharic ? "የዝግጅቱን ስም፣ ቦታ ወይም ቀን ይቀይሩ።" : "Try a different event name, location, category, or date.") : (isAmharic ? "በTIKÉT ላይ የታተሙ ዝግጅቶች እዚህ ይታያሉ።" : "Published events will appear here.")}</p></div>}
      </section>
      <section id="about" className="mb-12 grid gap-5 rounded-xl bg-[#f0eee5] p-6 md:grid-cols-3 md:p-8">{(isAmharic?[[ShieldCheck,"የታመነ የክፍያ ማረጋገጫ","የክፍያ ደረሰኞች በTIKÉT አስተዳዳሪ በእጅ ይመረመራሉ።"],[CalendarDays,"ቀላል ምዝገባ","ዝግጅት ይምረጡ እና ለተሳታፊዎች ቦታ ይያዙ።"],[TicketCheck,"ዲጂታል ቲኬት","የተረጋገጡ ቲኬቶች የግል QR ኮድ ይይዛሉ።"]]:[[ShieldCheck,"Trusted payment review","Receipts are reviewed manually by a TIKÉT administrator."],[CalendarDays,"Simple registration","Find a gathering and reserve a place for each attendee."],[TicketCheck,"One ticket, easy entry","Approved tickets include an individual QR code."]]).map(([Icon,title,description])=>{const I=Icon as typeof ShieldCheck;return <div key={String(title)} className="flex gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-[var(--forest)]"><I size={20}/></span><div><b className="text-sm text-[var(--deep)]">{String(title)}</b><p className="mt-1 text-xs text-[var(--muted)]">{String(description)}</p></div></div>})}</section>
    </main>
    <footer className="bg-[#062f2c] py-8 text-white"><div className="mx-auto flex max-w-7xl flex-col justify-between gap-3 px-5 text-sm sm:flex-row"><span className="flex items-center gap-2 font-bold"><Image src="/church-logo.png" alt="" width={36} height={36} className="size-9 rounded-full"/>TIKÉT · Your next experience starts here</span><div className="flex flex-wrap gap-5 text-[#d5e2dc]"><Link href="/#about">About</Link><Link href="/contact">Contact</Link><Link href="/help">Help & support</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></div></div></footer>
  </>;
}

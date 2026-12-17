import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CalendarDays, MapPin, Sparkles, Ticket } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";
import { getRequestLocale } from "@/lib/locale";
import { translate } from "@/lib/i18n";
import { getPublicEventAvailability } from "@/lib/event-availability";

export const dynamic = "force-dynamic";

export default async function EventsPage() {
  const locale = await getRequestLocale();
  const am = locale === "am";
  const now = new Date();
  const events = await prisma.event.findMany({
    where: {
      status: "PUBLISHED", organizationId: PLATFORM_ORGANIZATION_ID, archivedAt: null,
      OR: [
        { startsAt: { gte: now } },
        { AND: [{ startsAt: { lt: now } }, { endsAt: { gt: now } }, { registrationDeadline: { gt: now } }] },
      ],
    },
    include: {
      category: { select: { name: true } },
      ticketCategories: { where: { active: true }, orderBy: { price: "asc" }, take: 1 },
    },
    orderBy: { startsAt: "asc" },
    take: 60,
  });
  const availability = await getPublicEventAvailability(events.map(event => event.id));

  return <main className="mx-auto min-h-screen max-w-7xl px-4 pb-10 pt-5 sm:px-6 md:py-10">
    <Link href="/dashboard" className="inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-[var(--forest)] hover:underline">← {translate(locale, "home")}</Link>

    <section className="relative mt-4 overflow-hidden rounded-[28px] bg-[var(--deep)] px-5 py-8 text-white shadow-[0_20px_60px_rgba(7,61,54,.18)] sm:px-8 sm:py-10 md:mt-6 md:px-12 md:py-14">
      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-2/3 opacity-30" style={{ backgroundImage: "radial-gradient(var(--gold) 1.2px,transparent 1.4px)", backgroundSize: "24px 24px", maskImage: "linear-gradient(to left,black,transparent)" }} />
      <div aria-hidden="true" className="absolute -right-12 -top-20 size-64 rounded-full border border-[var(--gold)]/30 md:right-[12%] md:top-1/2 md:-translate-y-1/2" />
      <div className="relative max-w-3xl">
        <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-bold tracking-[.14em] text-[var(--gold)]"><Sparkles size={14}/>{am ? "በአንድነት ይሰብሰቡ" : "GATHER. CELEBRATE. CONNECT."}</span>
        <h1 className="serif mt-5 max-w-2xl text-4xl leading-tight sm:text-5xl md:text-6xl">{am ? "ልዩ ዝግጅትዎን እዚህ ያግኙ" : "Find your next unforgettable gathering"}</h1>
        <p className="mt-4 max-w-xl text-sm leading-6 text-white/75 sm:text-base sm:leading-7">{am ? "ጉዞዎችን፣ ስብሰባዎችን እና ልዩ ዝግጅቶችን ይመልከቱ። ቦታዎን በቀላሉ ይያዙ።" : "Discover meaningful trips, inspiring gatherings, and special events. Find your people and reserve your place in just a few steps."}</p>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <a href="#all-events" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[var(--gold)] px-5 py-3 text-sm font-bold text-[var(--deep)] transition hover:brightness-105">{am ? "ዝግጅቶችን ይመልከቱ" : "Explore events"}<ArrowRight size={17}/></a>
          <span className="text-xs font-medium text-white/65">{events.length} {am ? "የሚመጡ ዝግጅቶች" : "upcoming events"}</span>
        </div>
      </div>
    </section>

    <section id="all-events" className="scroll-mt-6 pt-9 sm:pt-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-[11px] font-bold tracking-[.18em] text-[var(--forest)]">{am ? "ቀጣይ ዝግጅቶች" : "YOUR NEXT EXPERIENCE"}</p><h2 className="serif mt-1 text-3xl text-[var(--deep)] sm:text-4xl">{am ? "ሁሉም ዝግጅቶች" : "All events"}</h2></div>
        <span className="rounded-full bg-[#edf5ef] px-3 py-1.5 text-xs font-bold text-[var(--forest)]">{events.length} {am ? "ዝግጅቶች" : events.length === 1 ? "event" : "events"}</span>
      </div>

      {events.length ? <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {events.map((event) => {
          const remaining = availability.get(event.id) ?? 0;
          const lowestPrice = Number(event.ticketCategories[0]?.price || 0);
          const priceLabel = event.paymentMode === "FREE"
            ? translate(locale, "freeEvent")
            : lowestPrice === 0
              ? (am ? "ነፃ እና ክፍያ ያላቸው" : "Free & paid options")
              : `${event.currency} ${lowestPrice.toLocaleString(am ? "am-ET" : "en")}`;
          return <article key={event.id} className="group overflow-hidden rounded-[24px] border border-[var(--line)] bg-white shadow-[0_6px_24px_rgba(7,61,54,.06)] transition duration-200 hover:-translate-y-1 hover:border-[#b7c9bb] hover:shadow-[0_18px_40px_rgba(7,61,54,.13)]">
            <Link href={`/events/${event.slug}`} aria-label={`${am ? "ዝግጅቱን ይመልከቱ" : "View event"}: ${event.name}`} className="block">
              <div className="relative aspect-[16/10] overflow-hidden bg-gradient-to-br from-[#0b5146] via-[#176b55] to-[#132e46]">
                {event.posterKey ? <Image src={`/api/events/${encodeURIComponent(event.slug)}/assets/poster?v=${encodeURIComponent(event.posterKey)}`} alt={event.name} fill sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 33vw" className="object-cover transition duration-500 group-hover:scale-[1.03]" /> : <div aria-hidden="true" className="absolute inset-0 opacity-45" style={{ backgroundImage: "radial-gradient(#f4c542 1.4px,transparent 1.6px),linear-gradient(135deg,transparent 38%,#ffffff12 38% 39%,transparent 39% 61%,#ffffff12 61% 62%,transparent 62%)", backgroundSize: "22px 22px,100% 100%" }}><span className="serif absolute bottom-2 right-5 text-8xl text-[var(--gold)]/80">✥</span></div>}
                <div className="absolute inset-0 bg-gradient-to-t from-[#071f1c]/80 via-transparent to-black/10" />
                <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3.5 sm:p-4"><span className="max-w-[70%] truncate rounded-full border border-white/20 bg-[#073d36]/80 px-3 py-1.5 text-[11px] font-bold text-white backdrop-blur">{event.category.name}</span><span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--gold)] px-3 py-1.5 text-[11px] font-extrabold text-[var(--deep)]"><Ticket size={13}/>{priceLabel}</span></div>
                <div className="absolute inset-x-4 bottom-4 text-white"><p className="flex items-center gap-1.5 text-xs font-semibold text-white/85"><CalendarDays size={14}/>{event.startsAt.toLocaleDateString(am ? "am-ET" : "en", { dateStyle: "medium", timeZone: "Africa/Addis_Ababa" })}</p><h3 className="serif mt-1 line-clamp-2 text-2xl leading-tight drop-shadow sm:text-[26px]">{event.name}</h3></div>
              </div>
              <div className="p-4 sm:p-5">
                <p className="flex min-w-0 items-center gap-2 text-sm text-[var(--muted)]"><MapPin size={16} className="shrink-0 text-[var(--forest)]"/><span className="truncate">{event.city || event.location}</span></p>
                <div className="mt-4 flex items-center justify-between gap-3 border-t border-[var(--line)] pt-3.5"><span className="text-xs font-medium text-[var(--muted)]">{remaining === 0 ? (am ? "ቦታ የለም" : "Sold out") : `${remaining.toLocaleString(am ? "am-ET" : "en")} ${am ? "ቦታዎች ቀርተዋል" : remaining === 1 ? "place left" : "places left"}`}</span><span className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[var(--deep)] px-4 py-2 text-xs font-bold text-white transition group-hover:bg-[var(--forest)]">{am ? "ዝርዝሩን ይመልከቱ" : "Explore event"}<ArrowRight size={15}/></span></div>
              </div>
            </Link>
          </article>;
        })}
      </div> : <div className="mt-6 rounded-[24px] border border-dashed border-[#cbd8ce] bg-white px-5 py-12 text-center"><span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#edf5ef] text-[var(--forest)]"><CalendarDays size={24}/></span><h2 className="serif mt-4 text-2xl text-[var(--deep)]">{am ? "ዝግጅቶች በቅርቡ ይመጣሉ" : "The next gathering is on its way"}</h2><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[var(--muted)]">{am ? "አዲስ ዝግጅቶች ሲታተሙ እዚህ ይታያሉ።" : "Newly published events will appear here. Check back soon for your next experience."}</p><Link href="/" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-white">{am ? "ወደ መነሻ ገጽ" : "Back to home"}<ArrowRight size={16}/></Link></div>}
    </section>
  </main>;
}

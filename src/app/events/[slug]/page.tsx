import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { CalendarDays, MapPin, Users } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";
import SaveActivityButton from "@/app/saved/save-activity-button";
import { getRequestLocale } from "@/lib/locale";
import { translate } from "@/lib/i18n";
import { getPublicEventAvailability, getPublicTicketAvailability } from "@/lib/event-availability";

export const dynamic = "force-dynamic";

export default async function EventDetailsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ published?: string }> }) {
  const [{ slug }, { published }] = await Promise.all([params, searchParams]);
  const locale = await getRequestLocale();
  const event = await prisma.event.findFirst({
    where: { slug, status: "PUBLISHED", organizationId: PLATFORM_ORGANIZATION_ID, archivedAt: null },
    include: { category: { select: { name: true } }, ticketCategories: { where: { active: true }, orderBy: { price: "asc" } } },
  });
  if (!event) notFound();
  const currency = event.currency;
  const [eventAvailability, categoryAvailability] = await Promise.all([getPublicEventAvailability([event.id]), getPublicTicketAvailability(event.ticketCategories.map(category => category.id))]);
  const remaining = eventAvailability.get(event.id) ?? 0;

  return <main className="admin-content mx-auto min-h-screen max-w-5xl px-5 py-8 sm:py-10">
    <Link href="/events" className="text-sm font-semibold text-[var(--forest)]">← TIKÉT · {translate(locale, "events")}</Link>
    {published === "1" && <p role="status" className="mt-5 rounded-xl bg-[#e6f3e8] p-4 text-sm font-semibold text-[#287044]">Your event is published and now appears in available events.</p>}
    {event.posterKey && <div className="relative mt-5 h-56 overflow-hidden rounded-2xl bg-[#e8eee8] sm:h-80"><Image src={`/api/events/${encodeURIComponent(event.slug)}/assets/poster?v=${encodeURIComponent(event.posterKey || "")}`} alt={`${event.name} poster`} fill sizes="(max-width: 1024px) 100vw, 1024px" className="object-cover" /></div>}
    <section className="event-detail-hero mt-5 p-7 text-white md:p-12"><div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-2/3 opacity-25" style={{ backgroundImage: "radial-gradient(var(--gold) 1.4px,transparent 1.6px)", backgroundSize: "22px 22px", maskImage: "linear-gradient(to left,black,transparent)" }}/><div className="relative"><span className="inline-flex rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--gold)]">{event.category.name}</span><h1 className="serif mt-6 max-w-3xl text-4xl leading-tight md:text-5xl">{event.name}</h1><div className="mt-7 flex flex-wrap gap-x-6 gap-y-3 text-sm text-[#e0e9e4]"><span className="flex items-center gap-2"><CalendarDays size={16}/>{event.startsAt.toLocaleString(locale === "am" ? "am-ET" : "en", { dateStyle: "long", timeStyle: "short" })}</span><span className="flex items-center gap-2"><MapPin size={16}/>{[event.venue, event.city, event.address, event.location].filter(Boolean).join(" · ")}</span><span className="flex items-center gap-2"><Users size={16}/>{remaining.toLocaleString(locale === "am" ? "am-ET" : "en")} {locale === "am" ? "ቦታዎች ቀርተዋል" : remaining === 1 ? "place left" : "places left"}</span></div></div></section>
    <div className="grid gap-6 py-8 md:grid-cols-[1fr_330px]"><article className="event-detail-panel p-5 sm:p-7"><h2 className="serif text-2xl text-[var(--deep)]">{translate(locale, "aboutEvent")}</h2><p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-[#59645e]">{event.description}</p>{(event.terms || event.termsFileKey) && <><h3 className="serif mt-8 text-xl text-[var(--deep)]">{locale === "am" ? "ውሎች እና ሁኔታዎች" : "Terms and conditions"}</h3>{event.terms && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#59645e]">{event.terms}</p>}{event.termsFileKey && <a href={`/api/events/${encodeURIComponent(event.slug)}/assets/terms`} className="mt-3 inline-block text-sm font-semibold text-[var(--forest)] underline" target="_blank" rel="noreferrer">{locale === "am" ? "የውሎች PDF ያውርዱ" : "Download terms PDF"} ↗</a>}</>}</article>
      <aside className="event-detail-panel h-fit p-5 sm:p-6"><p className="text-xs font-bold tracking-[.15em] text-[var(--forest)]">{translate(locale, "ticketOptions")}</p><div className="mt-3 divide-y divide-[#edf0eb]">{event.ticketCategories.map(category=><div key={category.id} className="flex items-center justify-between gap-3 py-3"><div><b className="text-sm text-[var(--deep)]">{category.name}</b>{category.description&&<p className="mt-1 text-xs text-[var(--muted)]">{category.description}</p>}<p className="mt-1 text-xs text-[var(--muted)]">{categoryAvailability.get(category.id) ?? 0} {locale === "am" ? "ቀሪ" : "left"}</p></div><b className="whitespace-nowrap text-sm text-[var(--forest)]">{Number(category.price)===0?translate(locale,"freeEvent"):`${currency} ${Number(category.price).toLocaleString(locale === "am" ? "am-ET" : "en")}`}</b></div>)}</div><div className="mt-4 flex flex-wrap items-center gap-2"><Link href={`/events/${event.slug}/register`} className="min-w-[12rem] flex-1 rounded-xl bg-[var(--forest)] px-4 py-3 text-center font-semibold text-white transition hover:bg-[var(--deep)]">{locale === "am" ? "ይመዝገቡ" : "Choose a ticket"}</Link><SaveActivityButton eventId={event.id}/></div><p className="mt-3 text-center text-[11px] text-[var(--muted)]">{locale === "am" ? "ምዝገባ የሚዘጋበት ቀን" : "Registration closes"} {event.registrationDeadline.toLocaleDateString(locale === "am" ? "am-ET" : "en", { dateStyle: "medium" })}</p></aside>
    </div>
  </main>;
}

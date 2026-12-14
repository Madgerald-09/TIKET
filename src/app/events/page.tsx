import Link from "next/link";
import { CalendarDays, MapPin } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";
import { getRequestLocale } from "@/lib/locale";
import { translate } from "@/lib/i18n";

export const dynamic = "force-dynamic";
export default async function EventsPage() {
  const locale = await getRequestLocale();
  const now = new Date();
  const events = await prisma.event.findMany({ where: { status: "PUBLISHED", organizationId: PLATFORM_ORGANIZATION_ID, archivedAt: null, OR: [{ startsAt: { gte: now } }, { AND: [{ startsAt: { lt: now } }, { endsAt: { gt: now } }, { registrationDeadline: { gt: now } }] }] }, include: { category: { select: { name: true } }, ticketCategories: { where: { active: true }, orderBy: { price: "asc" }, take: 1 } }, orderBy: { startsAt: "asc" }, take: 60 });
  return <main className="mx-auto min-h-screen max-w-6xl px-5 py-8 md:py-12"><Link href="/dashboard" className="text-sm font-semibold text-[var(--forest)]">← {translate(locale, "home")}</Link><p className="mt-8 text-xs font-bold tracking-[.18em] text-[var(--forest)]">{translate(locale, "discover")}</p><h1 className="serif mt-2 text-4xl text-[var(--deep)]">{locale === "am" ? "ለመሰብሰብ የሚያስደስቱ ዝግጅቶች" : "Events worth gathering for"}</h1><p className="mt-2 text-[var(--muted)]">{locale === "am" ? "በTIKÉT ላይ የሚመጡ ዝግጅቶችን ይመልከቱ።" : "Browse upcoming events on TIKÉT."}</p><div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{events.map(event => <Link key={event.id} href={`/events/${event.slug}`} className="rounded-2xl border border-[var(--line)] bg-white p-5 transition hover:shadow-md"><span className="rounded-full bg-[#edf5ef] px-3 py-1 text-xs font-semibold text-[var(--forest)]">{event.category.name}</span><h2 className="serif mt-4 text-xl text-[var(--deep)]">{event.name}</h2><p className="mt-4 flex items-center gap-2 text-sm text-[var(--muted)]"><CalendarDays size={15}/>{event.startsAt.toLocaleString(locale === "am" ? "am-ET" : "en", { dateStyle: "medium", timeStyle: "short" })}</p><p className="mt-2 flex items-center gap-2 text-sm text-[var(--muted)]"><MapPin size={15}/>{event.location}</p><b className="mt-4 block text-sm text-[var(--forest)]">{event.paymentMode === "FREE" ? translate(locale, "freeEvent") : Number(event.ticketCategories[0]?.price || 0) === 0 ? "Free & paid options" : `${event.currency} ${Number(event.ticketCategories[0]?.price || 0).toLocaleString(locale === "am" ? "am-ET" : "en")}`}</b></Link>)}</div>{events.length === 0 && <p className="mt-8 rounded-2xl border border-dashed border-[var(--line)] bg-white p-10 text-center text-[var(--muted)]">{translate(locale, "noEvents")}</p>}</main>;
}

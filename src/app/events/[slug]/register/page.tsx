import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import RegistrationForm from "./registration-form";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";
import { getRequestLocale } from "@/lib/locale";
import { translate } from "@/lib/i18n";
import { getPublicEventAvailability, getPublicTicketAvailability } from "@/lib/event-availability";

export const dynamic = "force-dynamic";

export default async function EventRegistrationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await prisma.event.findFirst({
    where: { slug, status: "PUBLISHED", organizationId: PLATFORM_ORGANIZATION_ID, archivedAt: null },
    include: { ticketCategories: { where: { active: true }, orderBy: { price: "asc" } } },
  });
  if (!event) notFound();
  const locale = await getRequestLocale();
  const [eventAvailability, categoryAvailability] = await Promise.all([
    getPublicEventAvailability([event.id]),
    getPublicTicketAvailability(event.ticketCategories.map(category => category.id)),
  ]);
  const eventRemaining = eventAvailability.get(event.id) ?? 0;
  const categories = event.ticketCategories.map(category => ({
    id: category.id, name: category.name, description: category.description,
    price: Number(category.price), capacity: category.capacity,
    remaining: Math.min(eventRemaining, categoryAvailability.get(category.id) ?? 0),
  }));
  const idempotencyKey = crypto.randomUUID();
  return <main className="mx-auto min-h-screen max-w-4xl px-5 py-8"><Link href={`/events/${event.slug}`} className="text-sm font-semibold text-[var(--forest)]">← {translate(locale,"eventDetails")}</Link><div className="mt-6 grid gap-8 md:grid-cols-[1fr_330px]"><section><p className="text-xs font-bold tracking-[.15em] text-[var(--forest)]">{translate(locale,"registration")}</p><h1 className="serif mt-2 text-3xl text-[var(--deep)]">{translate(locale,"reservePlace")}</h1><p className="mt-2 text-sm text-[var(--muted)]">{event.name}</p><RegistrationForm eventSlug={event.slug} categories={categories} idempotencyKey={idempotencyKey} currency={event.currency} locale={locale}/></section><aside className="h-fit rounded-xl border border-[var(--line)] bg-white p-5"><h2 className="serif text-xl text-[var(--deep)]">{translate(locale,"eventDetails")}</h2><p className="mt-3 text-sm text-[#5c675f]">{event.startsAt.toLocaleString(locale==="am"?"am-ET":"en", { dateStyle: "long", timeStyle: "short" })}</p><p className="mt-2 text-sm text-[#5c675f]">{event.location}</p><p className="mt-4 border-t border-[var(--line)] pt-3 text-xs leading-5 text-[var(--muted)]">{eventRemaining.toLocaleString(locale === "am" ? "am-ET" : "en")} {locale === "am" ? "ቦታዎች ቀርተዋል" : eventRemaining === 1 ? "place remaining" : "places remaining"}. Free ticket types are confirmed immediately. Paid ticket types require payment review.</p></aside></div></main>;
}

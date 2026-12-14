import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import RegistrationForm from "./registration-form";
import { getCurrentSession } from "@/lib/authorization";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";
import { getRequestLocale } from "@/lib/locale";
import { translate } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function EventRegistrationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await prisma.event.findFirst({
    where: { slug, status: "PUBLISHED", organizationId: PLATFORM_ORGANIZATION_ID, archivedAt: null },
    include: { ticketCategories: { where: { active: true }, orderBy: { price: "asc" } } },
  });
  if (!event) notFound();
  const session = await getCurrentSession();
  const locale = await getRequestLocale();
  const now = new Date();
  const categories = await Promise.all(event.ticketCategories.map(async category => {
    const sold = await prisma.registrationParticipant.count({ where: { ticketCategoryId: category.id, registration: { eventId: event.id, status: { in: ["APPROVED", "PAYMENT_PENDING", "AWAITING_PAYMENT"] }, OR: [{ status: { in: ["APPROVED", "PAYMENT_PENDING"] } }, { reservationExpiresAt: { gt: now } }] } } });
    return { id: category.id, name: category.name, description: category.description, price: Number(category.price), capacity: category.capacity, remaining: Math.max(0, category.capacity - sold) };
  }));
  const idempotencyKey = crypto.randomUUID();
  return <main className="mx-auto min-h-screen max-w-4xl px-5 py-8"><Link href={`/events/${event.slug}`} className="text-sm font-semibold text-[var(--forest)]">← {translate(locale,"eventDetails")}</Link><div className="mt-6 grid gap-8 md:grid-cols-[1fr_330px]"><section><p className="text-xs font-bold tracking-[.15em] text-[var(--forest)]">{translate(locale,"registration")}</p><h1 className="serif mt-2 text-3xl text-[var(--deep)]">{translate(locale,"reservePlace")}</h1><p className="mt-2 text-sm text-[var(--muted)]">{event.name}</p>{session&&!session.user.banned&&session.user.emailVerified?<RegistrationForm eventSlug={event.slug} categories={categories} idempotencyKey={idempotencyKey} currency={event.currency} paymentMode={event.paymentMode} locale={locale}/>:<div className="mt-6 rounded-xl border border-[var(--line)] bg-white p-5"><h2 className="serif text-xl text-[var(--deep)]">{translate(locale,"signInToBook")}</h2><p className="mt-2 text-sm leading-6 text-[var(--muted)]">{translate(locale,"savedBookings")}</p><div className="mt-4 flex flex-wrap gap-3"><Link href="/login" className="rounded-lg bg-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-white">{locale==="am"?"ግባ":"Sign in"}</Link><Link href="/register" className="rounded-lg border border-[var(--line)] px-4 py-2.5 text-sm font-semibold text-[var(--deep)]">{translate(locale,"createAccount")}</Link></div></div>}</section><aside className="h-fit rounded-xl border border-[var(--line)] bg-white p-5"><h2 className="serif text-xl text-[var(--deep)]">{translate(locale,"eventDetails")}</h2><p className="mt-3 text-sm text-[#5c675f]">{event.startsAt.toLocaleString(locale==="am"?"am-ET":"en", { dateStyle: "long", timeStyle: "short" })}</p><p className="mt-2 text-sm text-[#5c675f]">{event.location}</p><p className="mt-4 border-t border-[var(--line)] pt-3 text-xs leading-5 text-[var(--muted)]">{event.paymentMode === "FREE" ? (locale==="am"?"ነፃ ቦታ ማስያዣ ወዲያውኑ ይረጋገጣል።":"Free bookings are confirmed immediately.") : (locale==="am"?"ክፍያዎ በአስተዳዳሪ ከተፈቀደ በኋላ ቲኬት ይሰጣል።":"Tickets are issued only after an administrator approves your payment.")}</p></aside></div></main>;
}

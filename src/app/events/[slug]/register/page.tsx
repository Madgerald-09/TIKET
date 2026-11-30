import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import RegistrationForm from "./registration-form";

export const dynamic = "force-dynamic";

export default async function EventRegistrationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await prisma.event.findFirst({
    where: { slug, status: "PUBLISHED", organization: { status: "VERIFIED" } },
    include: { organization: { select: { name: true } }, ticketCategories: { where: { active: true }, orderBy: { price: "asc" } } },
  });
  if (!event) notFound();
  const now = new Date();
  const categories = await Promise.all(event.ticketCategories.map(async category => {
    const sold = await prisma.registrationParticipant.count({ where: { ticketCategoryId: category.id, registration: { eventId: event.id, status: { in: ["APPROVED", "PAYMENT_PENDING", "AWAITING_PAYMENT"] }, OR: [{ status: { in: ["APPROVED", "PAYMENT_PENDING"] } }, { reservationExpiresAt: { gt: now } }] } } });
    return { id: category.id, name: category.name, description: category.description, price: Number(category.price), capacity: category.capacity, remaining: Math.max(0, category.capacity - sold) };
  }));
  const idempotencyKey = crypto.randomUUID();
  return <main className="mx-auto min-h-screen max-w-4xl px-5 py-8"><Link href={`/events/${event.slug}`} className="text-sm font-semibold text-[var(--forest)]">← Event details</Link><div className="mt-6 grid gap-8 md:grid-cols-[1fr_330px]"><section><p className="text-xs font-bold tracking-[.15em] text-[var(--forest)]">REGISTRATION</p><h1 className="serif mt-2 text-3xl text-[var(--deep)]">Reserve your place</h1><p className="mt-2 text-sm text-[var(--muted)]">{event.name} · {event.organization.name}</p><RegistrationForm eventSlug={event.slug} categories={categories} idempotencyKey={idempotencyKey}/></section><aside className="h-fit rounded-xl border border-[var(--line)] bg-white p-5"><h2 className="serif text-xl text-[var(--deep)]">Event details</h2><p className="mt-3 text-sm text-[#5c675f]">{event.startsAt.toLocaleString("en", { dateStyle: "long", timeStyle: "short" })}</p><p className="mt-2 text-sm text-[#5c675f]">{event.location}</p><p className="mt-4 border-t border-[var(--line)] pt-3 text-xs leading-5 text-[var(--muted)]">Registrations reserve capacity for 30 minutes while payment is arranged. Tickets are issued only after payment approval, except free registration.</p></aside></div></main>;
}

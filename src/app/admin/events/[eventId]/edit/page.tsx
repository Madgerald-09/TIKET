import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireSystemAdministrator } from "@/lib/authorization";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";
import { prisma } from "@/lib/prisma";
import AdminEventForm from "../../event-form";

export const dynamic = "force-dynamic";

export default async function EditPlatformEventPage({ params, searchParams }: { params: Promise<{ eventId: string }>; searchParams: Promise<{ error?: string }> }) {
  try { await requireSystemAdministrator(); } catch { redirect("/login"); }
  const [{ eventId }, { error }] = await Promise.all([params, searchParams]);
  const [event, categories] = await Promise.all([
    prisma.event.findFirst({
      where: { id: eventId, organizationId: PLATFORM_ORGANIZATION_ID },
      include: { ticketCategories: { where: { active: true }, orderBy: { createdAt: "asc" } }, paymentMethods: { orderBy: { createdAt: "asc" } } },
    }),
    prisma.eventCategory.findMany({ where: { organizationId: null, isSystem: true, active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  if (!event) notFound();
  const initial = {
    id: event.id,
    name: event.name,
    description: event.description,
    categoryId: event.categoryId,
    venue: event.venue,
    city: event.city,
    address: event.address,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
    registrationOpensAt: event.registrationOpensAt,
    registrationDeadline: event.registrationDeadline,
    maxTicketsPerUser: event.maxTicketsPerUser,
    contactInfo: event.contactInfo,
    terms: event.terms,
    paymentMode: event.paymentMode,
    currency: event.currency,
    ticketCategories: event.ticketCategories.map(ticket => ({ name: ticket.name, description: ticket.description, price: Number(ticket.price), capacity: ticket.capacity })),
    paymentMethods: event.paymentMethods.filter(method => method.eventId === event.id).map(method => ({ name: method.name, accountHolder: method.accountHolder, accountNumber: method.accountNumber, instructions: method.instructions, externalUrl: method.externalUrl })),
  } as const;
  return <main className="mx-auto min-h-screen max-w-4xl px-5 py-8 md:py-12">
    <Link href="/admin/events" className="text-sm font-semibold text-[var(--forest)]">← Events</Link>
    <p className="mt-8 text-xs font-bold tracking-[.18em] text-[var(--forest)]">EDIT EVENT</p>
    <h1 className="serif mt-2 text-4xl text-[var(--deep)]">{event.name}</h1>
    <AdminEventForm categories={categories} initial={initial} error={error}/>
  </main>;
}

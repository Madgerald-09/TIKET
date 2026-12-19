import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSystemAdministrator } from "@/lib/authorization";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";
import { prisma } from "@/lib/prisma";
import TicketScanner from "@/app/dashboard/organizations/[slug]/scanner/ticket-scanner";

export const dynamic = "force-dynamic";

export default async function PlatformTicketScannerPage() {
  try {
    await requireSystemAdministrator();
  } catch {
    redirect("/admin/login");
  }

  const events = await prisma.event.findMany({
    where: { organizationId: PLATFORM_ORGANIZATION_ID, status: "PUBLISHED", archivedAt: null },
    select: { id: true, name: true, startsAt: true },
    orderBy: { startsAt: "desc" },
  });

  return <main className="admin-content mx-auto min-h-screen max-w-5xl px-4 py-6 sm:px-6 md:py-10">
    <Link href="/admin" className="text-sm font-semibold text-[var(--forest)]">← Administration</Link>
    <p className="section-kicker mt-8">EVENT ENTRY</p>
    <h1 className="serif mt-2 text-4xl text-[var(--deep)]">Ticket scanner</h1>
    <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted)]">Choose a published event and scan each attendee’s QR code. A valid ticket is checked in once and repeat scans are rejected.</p>
    {events.length
      ? <TicketScanner events={events}/>
      : <div className="admin-card mt-6 border-dashed p-8 text-sm text-[var(--muted)]">There are no published platform events available for check-in.</div>}
  </main>;
}

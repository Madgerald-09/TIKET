import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireOrganizationRole } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import { publishApprovedEvent } from "@/app/dashboard/events/actions";

export const dynamic = "force-dynamic";

function eventStatusLabel(status: string) {
  if (status === "PENDING_APPROVAL") return "Waiting for platform review";
  if (status === "APPROVED") return "Approved · ready to publish";
  return status.replaceAll("_", " ");
}

export default async function OrganizationWorkspace({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const organization = await prisma.organization.findUnique({
    where: { slug },
    select: { id: true, name: true, status: true },
  });
  if (!organization) notFound();

  let scope;
  try {
    scope = await requireOrganizationRole(organization.id, ["CHURCH_ADMIN", "PAYMENT_VERIFIER", "ENTRANCE_STAFF"]);
  } catch {
    redirect("/dashboard");
  }

  const [events, pendingPayments, registrations, attendance, pendingRefunds] = await Promise.all([
    prisma.event.findMany({
      where: { organizationId: organization.id },
      include: { category: { select: { name: true } }, _count: { select: { registrations: true, tickets: true } } },
      orderBy: { startsAt: "desc" },
      take: 30,
    }),
    prisma.payment.count({ where: { organizationId: organization.id, status: "PENDING" } }),
    prisma.registration.count({ where: { organizationId: organization.id } }),
    prisma.qRCheckIn.count({ where: { organizationId: organization.id } }),
    prisma.refund.count({ where: { organizationId: organization.id, status: { in: ["PENDING", "APPROVED"] } } }),
  ]);
  const canManage = scope.role === "SUPER_ADMIN" || scope.role === "CHURCH_ADMIN";
  const canVerify = canManage || scope.role === "PAYMENT_VERIFIER";
  const canScan = canManage || scope.role === "ENTRANCE_STAFF";

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-5 py-8">
      <Link href="/dashboard" className="text-sm font-semibold text-[var(--forest)]">← All organizations</Link>
      <header className="mt-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold tracking-[.16em] text-[var(--forest)]">ORGANIZATION WORKSPACE</p>
          <h1 className="serif mt-2 text-4xl text-[var(--deep)]">{organization.name}</h1>
          <p className="mt-2 text-sm text-[var(--muted)]">{scope.role.replaceAll("_", " ")} · {organization.status.replaceAll("_", " ")}</p>
        </div>
        {canManage && organization.status === "VERIFIED" && (
          <Link href="/dashboard/events/new" className="rounded-lg bg-[var(--forest)] px-4 py-3 text-sm font-semibold text-white">＋ Submit event</Link>
        )}
      </header>

      <div className="mt-7 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["Events", events.length], ["Registrations", registrations], ["Pending payments", pendingPayments], ["Attendance", attendance]].map(([label, value]) => (
          <div key={String(label)} className="rounded-xl border border-[var(--line)] bg-white p-4">
            <p className="text-xs text-[var(--muted)]">{label}</p>
            <b className="mt-2 block text-2xl text-[var(--deep)]">{value}</b>
          </div>
        ))}
      </div>

      <div className="mt-5 flex flex-wrap gap-2">
        {canVerify && <Link href={`/dashboard/organizations/${slug}/payments`} className="rounded-lg border border-[#d8ded8] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--deep)]">Payment review {pendingPayments > 0 && <span className="ml-1 rounded-full bg-[#fff4d7] px-2 text-[#866314]">{pendingPayments}</span>}</Link>}
        {canManage && <Link href={`/dashboard/organizations/${slug}/refunds`} className="rounded-lg border border-[#d8ded8] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--deep)]">Refunds {pendingRefunds > 0 && <span className="ml-1 rounded-full bg-[#fff4d7] px-2 text-[#866314]">{pendingRefunds}</span>}</Link>}
        {canManage && <Link href={`/dashboard/organizations/${slug}/reports`} className="rounded-lg border border-[#d8ded8] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--deep)]">Reports</Link>}
        {canScan && <Link href={`/dashboard/organizations/${slug}/attendance`} className="rounded-lg border border-[#d8ded8] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--deep)]">Attendance records</Link>}
        {canScan && <Link href={`/dashboard/organizations/${slug}/scanner`} className="rounded-lg bg-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-white">Entrance scanner</Link>}
        {canManage && <Link href={`/dashboard/organizations/${slug}/settings`} className="rounded-lg border border-[#d8ded8] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--deep)]">Organization settings</Link>}
        {canManage && <Link href={`/dashboard/organizations/${slug}/audit`} className="rounded-lg border border-[#d8ded8] bg-white px-4 py-2.5 text-sm font-semibold text-[var(--deep)]">Audit log</Link>}
      </div>

      <section className="mt-8">
        <h2 className="serif text-2xl text-[var(--deep)]">Event management</h2>
        <div className="mt-4 space-y-3 md:hidden">
          {events.map(event => (
            <article key={event.id} className="rounded-xl border border-[var(--line)] bg-white p-4">
              <div className="flex items-start justify-between gap-3">
                <h3 className="min-w-0 font-semibold text-[var(--deep)]">
                  {canManage ? <Link href={`/dashboard/events/${event.id}/edit`} className="break-words">{event.name}</Link> : event.name}
                </h3>
                <span className="shrink-0 rounded-full bg-[#f0f2ed] px-2.5 py-1 text-[10px] font-bold">{eventStatusLabel(event.status)}</span>
              </div>
              <p className="mt-2 text-xs text-[var(--muted)]">{event.category.name} · {event.startsAt.toLocaleDateString()}</p>
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div><p className="text-xs text-[var(--muted)]">Registrations</p><b>{event._count.registrations}</b></div>
                <div><p className="text-xs text-[var(--muted)]">Tickets</p><b>{event._count.tickets}</b></div>
              </div>
              {canManage && event.status === "APPROVED" && (
                <form action={publishApprovedEvent} className="mt-4 border-t border-[var(--line)] pt-3">
                  <input type="hidden" name="eventId" value={event.id} />
                  <button className="w-full rounded-lg bg-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-white">Publish event</button>
                </form>
              )}
            </article>
          ))}
          {!events.length && <div className="rounded-xl border border-dashed border-[#cfd8d0] bg-white p-8 text-center text-sm text-[var(--muted)]">No events yet.</div>}
        </div>

        <div className="mt-4 hidden overflow-hidden rounded-xl border border-[var(--line)] bg-white md:block">
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-left text-sm">
              <thead className="bg-[#fafbf9] text-[10px] uppercase tracking-wider text-[var(--muted)]">
                <tr><th className="p-3">Event</th><th className="p-3">Category</th><th className="p-3">Date</th><th className="p-3">Registrations</th><th className="p-3">Tickets</th><th className="p-3">Status / action</th></tr>
              </thead>
              <tbody>
                {events.map(event => (
                  <tr key={event.id} className="border-t border-[var(--line)]">
                    <td className="p-3 font-semibold text-[var(--deep)]">{canManage ? <Link className="hover:text-[var(--forest)]" href={`/dashboard/events/${event.id}/edit`}>{event.name}</Link> : event.name}</td>
                    <td className="p-3">{event.category.name}</td>
                    <td className="p-3">{event.startsAt.toLocaleDateString()}</td>
                    <td className="p-3">{event._count.registrations}</td>
                    <td className="p-3">{event._count.tickets}</td>
                    <td className="p-3">
                      <span className="mr-2 rounded-full bg-[#f0f2ed] px-2 py-1 text-[10px] font-bold">{eventStatusLabel(event.status)}</span>
                      {canManage && event.status === "APPROVED" && <form action={publishApprovedEvent} className="inline"><input type="hidden" name="eventId" value={event.id} /><button className="text-xs font-semibold text-[var(--forest)]">Publish</button></form>}
                    </td>
                  </tr>
                ))}
                {!events.length && <tr><td colSpan={6} className="p-8 text-center text-sm text-[var(--muted)]">No events yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </main>
  );
}

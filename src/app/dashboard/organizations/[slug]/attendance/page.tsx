import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireOrganizationRole } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

type Search = { q?: string; event?: string; page?: string };

export default async function AttendancePage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Search> }) {
  const [{ slug }, filters] = await Promise.all([params, searchParams]);
  const organization = await prisma.organization.findUnique({ where: { slug }, select: { id: true, name: true } });
  if (!organization) notFound();

  try { await requireOrganizationRole(organization.id, ["CHURCH_ADMIN", "ENTRANCE_STAFF"]); }
  catch { redirect(`/dashboard/organizations/${slug}`); }

  const events = await prisma.event.findMany({ where: { organizationId: organization.id }, orderBy: { startsAt: "desc" }, select: { id: true, name: true } });
  const eventId = events.some(event => event.id === filters.event) ? filters.event : undefined;
  const query = filters.q?.trim().slice(0, 100);
  const pageNumber = Math.max(1, Math.min(10000, Number.parseInt(filters.page || "1", 10) || 1));
  const pageSize = 50;
  const where = {
    organizationId: organization.id,
    ...(eventId ? { eventId } : {}),
    ...(query ? { OR: [
      { ticket: { ticketCode: { contains: query, mode: "insensitive" as const } } },
      { ticket: { participant: { fullName: { contains: query, mode: "insensitive" as const } } } },
    ] } : {}),
  };
  const [total, records] = await Promise.all([
    prisma.qRCheckIn.count({ where }),
    prisma.qRCheckIn.findMany({
      where,
      include: {
        event: { select: { name: true, startsAt: true } },
        ticket: { select: { ticketCode: true, participant: { select: { fullName: true, ticketCategory: { select: { name: true } } } } } },
        staff: { select: { name: true } },
      },
      orderBy: { checkedInAt: "desc" },
      skip: (pageNumber - 1) * pageSize,
      take: pageSize,
    }),
  ]);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (page: number) => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (eventId) params.set("event", eventId);
    params.set("page", String(page));
    return `/dashboard/organizations/${slug}/attendance?${params.toString()}`;
  };

  return <main className="mx-auto min-h-screen max-w-6xl px-5 py-8">
    <Link href={`/dashboard/organizations/${slug}`} className="text-sm font-semibold text-[var(--forest)]">← {organization.name}</Link>
    <p className="mt-8 text-xs font-bold tracking-[.16em] text-[var(--forest)]">ENTRANCE OPERATIONS</p>
    <h1 className="serif mt-2 text-4xl text-[var(--deep)]">Attendance</h1>
    <p className="mt-2 text-sm text-[var(--muted)]">Search check-ins by attendee or ticket ID, and filter by event.</p>
    <form method="get" className="mt-6 grid gap-3 rounded-xl border border-[var(--line)] bg-white p-4 sm:grid-cols-[1fr_1fr_auto]">
      <label className="text-xs font-semibold text-[#59645e]">Attendee or ticket ID<input name="q" defaultValue={query} placeholder="Search attendance" className="mt-1 block h-10 w-full rounded-lg border border-[#dce2dc] px-3 text-sm font-normal" /></label>
      <label className="text-xs font-semibold text-[#59645e]">Event<select name="event" defaultValue={eventId || ""} className="mt-1 block h-10 w-full rounded-lg border border-[#dce2dc] bg-white px-3 text-sm font-normal"><option value="">All events</option>{events.map(event => <option key={event.id} value={event.id}>{event.name}</option>)}</select></label>
      <div className="flex items-end gap-2"><button className="h-10 rounded-lg bg-[var(--forest)] px-4 text-sm font-semibold text-white">Filter</button><Link href={`/dashboard/organizations/${slug}/attendance`} className="inline-flex h-10 items-center rounded-lg border border-[#d8ded8] px-3 text-sm font-semibold text-[var(--deep)]">Clear</Link></div>
    </form>
    <div className="mt-4 flex items-center justify-between text-xs text-[var(--muted)]"><span>{total.toLocaleString()} attendance records · showing {total ? (pageNumber - 1) * pageSize + 1 : 0}–{Math.min(pageNumber * pageSize, total)}</span><a href={`/api/organizations/${encodeURIComponent(slug)}/reports?type=attendance`} className="font-semibold text-[var(--forest)]">Download CSV ↓</a></div>
    <div className="mt-3 overflow-hidden rounded-xl border border-[var(--line)] bg-white">
      <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-left text-sm">
        <thead className="bg-[#fafbf9] text-[10px] uppercase tracking-wider text-[var(--muted)]"><tr><th className="p-3">Attendee</th><th className="p-3">Event</th><th className="p-3">Ticket</th><th className="p-3">Category</th><th className="p-3">Checked in</th><th className="p-3">Staff</th><th className="p-3">Source</th></tr></thead>
        <tbody>{records.map(record => <tr key={record.id} className="border-t border-[var(--line)]"><td className="p-3 font-semibold text-[var(--deep)]">{record.ticket.participant.fullName}</td><td className="p-3">{record.event.name}</td><td className="p-3 font-mono text-xs">{record.ticket.ticketCode}</td><td className="p-3">{record.ticket.participant.ticketCategory.name}</td><td className="p-3">{record.checkedInAt.toLocaleString()}</td><td className="p-3">{record.staff.name}</td><td className="p-3">{record.offline ? "Offline sync" : "Online"}</td></tr>)}
        {!records.length && <tr><td colSpan={7} className="p-10 text-center text-sm text-[var(--muted)]">No attendance records match these filters.</td></tr>}</tbody>
      </table></div>
    </div>
    {pages > 1 && <nav aria-label="Attendance pages" className="mt-4 flex items-center justify-between"><Link aria-disabled={pageNumber <= 1} className={`rounded-lg border px-4 py-2 text-sm font-semibold ${pageNumber <= 1 ? "pointer-events-none opacity-40" : "border-[#d8ded8] text-[var(--deep)]"}`} href={href(pageNumber - 1)}>← Previous</Link><span className="text-sm text-[var(--muted)]">Page {pageNumber} of {pages}</span><Link aria-disabled={pageNumber >= pages} className={`rounded-lg border px-4 py-2 text-sm font-semibold ${pageNumber >= pages ? "pointer-events-none opacity-40" : "border-[#d8ded8] text-[var(--deep)]"}`} href={href(pageNumber + 1)}>Next →</Link></nav>}
    <p className="mt-5 text-xs text-[var(--muted)]">Access limited to this organization’s church administrators and entrance staff.</p>
  </main>;
}

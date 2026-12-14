import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Building2, CalendarCheck2, ChartNoAxesCombined, Settings2, ShieldCheck, Users, CreditCard, TicketCheck, ClipboardList, CircleHelp } from "lucide-react";
import { requireSystemAdministrator } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function PlatformAdminPage() {
  let actor: Awaited<ReturnType<typeof requireSystemAdministrator>>;
  try {
    actor = await requireSystemAdministrator();
  } catch {
    redirect("/dashboard");
  }

  const [pendingOrganizations, pendingEvents, organizationCount, userCount, unreadNotificationCount, pendingPayments, bookingCount, confirmedBookings, supportRequests] = await Promise.all([
    prisma.organizationVerification.count({ where: { status: "PENDING" } }),
    prisma.eventApproval.count({ where: { status: "PENDING" } }),
    prisma.organization.count(),
    prisma.user.count(),
    prisma.notification.count({ where: { userId: actor.id, readAt: null } }),
    prisma.payment.count({ where: { status: "PENDING" } }),
    prisma.registration.count(),
    prisma.registration.count({ where: { status: "APPROVED" } }),
    prisma.supportRequest.count({ where: { status: { not: "RESOLVED" } } }),
  ]);

  const sections = [
    { href: "/admin/organizations", title: "Organization verification", description: "Review and approve organizations before they publish events.", count: pendingOrganizations, countLabel: "pending review", icon: Building2 },
    { href: "/admin/events", title: "Event approvals", description: "Review submitted events and changes to published event details.", count: pendingEvents, countLabel: "pending review", icon: CalendarCheck2 },
    { href: "/dashboard/events/new", title: "Create event", description: "Submit a new event using a verified organization and the existing review process.", icon: CalendarCheck2 },
    { href: "/admin/administrators", title: "Administrators and staff", description: "Manage platform administrator access and inspect user roles.", count: userCount, countLabel: "user accounts", icon: Users },
    { href: "/admin/analytics", title: "Platform analytics", description: "Review aggregated platform activity and verified payment volume.", icon: ChartNoAxesCombined },
    { href: "/admin/payments", title: "Payment verification", description: "Review private receipts and approve or reject payments manually.", count: pendingPayments, countLabel: "awaiting review", icon: CreditCard },
    { href: "/admin/bookings", title: "Bookings", description: "Review platform bookings, payment state, and account ownership.", count: bookingCount, countLabel: "total bookings", icon: TicketCheck },
    { href: "/admin/users", title: "User accounts", description: "Search users and inspect their booking and payment history.", count: userCount, countLabel: "accounts", icon: Users },
    { href: "/admin/audit", title: "Audit history", description: "Review recorded privileged actions across the platform.", icon: ClipboardList },
    { href: "/admin/support", title: "Support requests", description: "Reply to user support tickets and update their status.", count: supportRequests, countLabel: "open requests", icon: CircleHelp },
    { href: "/admin/settings", title: "Platform settings", description: "Manage the platform-wide configuration.", icon: Settings2 },
  ];

  return <main className="mx-auto min-h-screen max-w-6xl px-5 py-8 md:py-10">
    <header className="flex flex-wrap items-center justify-between gap-4">
      <Link href="/dashboard" className="font-bold text-[var(--deep)]">TIKÉT · Platform administration</Link>
      <div className="flex items-center gap-3">
        <Link href="/notifications" className="rounded-lg border border-[#d8ded8] px-3 py-2 text-sm font-semibold text-[var(--deep)]">
          Notifications{unreadNotificationCount ? ` (${unreadNotificationCount})` : ""}
        </Link>
        <span className="inline-flex items-center gap-2 rounded-full bg-[#fff4d7] px-3 py-1.5 text-xs font-bold text-[#755913]"><ShieldCheck size={15}/> SUPER ADMIN</span>
      </div>
    </header>
    <section className="mt-10 rounded-2xl bg-[var(--deep)] p-7 text-white md:p-10">
      <p className="text-xs font-bold tracking-[.18em] text-[var(--gold)]">PLATFORM CONTROL CENTER</p>
      <h1 className="serif mt-3 text-4xl md:text-5xl">Super administrator</h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-[#d5e2dc]">Manage organization verification, event approvals, administrator access, settings, and platform-wide activity.</p>
      <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Metric label="Pending organizations" value={pendingOrganizations}/>
        <Metric label="Pending event reviews" value={pendingEvents}/>
        <Metric label="Organizations" value={organizationCount}/>
        <Metric label="Bookings" value={bookingCount}/>
        <Metric label="Confirmed bookings" value={confirmedBookings}/>
        <Metric label="Payments awaiting review" value={pendingPayments}/>
      </div>
    </section>
    <section className="mt-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-xs font-bold tracking-[.16em] text-[var(--forest)]">ADMINISTRATION</p><h2 className="serif mt-1 text-2xl text-[var(--deep)]">Platform tools</h2></div>
        <Link href="/dashboard" className="text-sm font-semibold text-[var(--forest)]">Organizer dashboard →</Link>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {sections.map(({ href, title, description, count, countLabel, icon: Icon }) => <Link key={href} href={href} className="group rounded-xl border border-[var(--line)] bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-[#b7c9bc] hover:shadow-md">
          <div className="flex items-start justify-between gap-3"><span className="grid size-11 place-items-center rounded-xl bg-[#eef4ee] text-[var(--forest)]"><Icon size={21}/></span>{count !== undefined && <span className="rounded-full bg-[#f5f2e9] px-2.5 py-1 text-[11px] font-semibold text-[#5b6257]">{count.toLocaleString()} {countLabel}</span>}</div>
          <h3 className="serif mt-4 text-xl text-[var(--deep)]">{title}</h3>
          <p className="mt-2 text-sm leading-6 text-[var(--muted)]">{description}</p>
          <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[var(--forest)]">Open tool <ArrowRight size={15} className="transition group-hover:translate-x-1"/></span>
        </Link>)}
      </div>
    </section>
    <p className="mt-8 text-xs text-[var(--muted)]">Access to this page is checked against your server-side Super Administrator role.</p>
  </main>;
}

function Metric({ label, value }: { label: string; value: number }) {
  return <div className="rounded-xl border border-white/15 bg-white/5 p-4"><p className="text-xs text-[#c8d9d1]">{label}</p><b className="mt-1 block text-2xl">{value.toLocaleString()}</b></div>;
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSystemAdministrator } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function PlatformAnalyticsPage() {
  try { await requireSystemAdministrator(); } catch { redirect("/dashboard"); }
  const [organizations, users, events, registrations, tickets, attendance, payments, revenue, pendingOrganizations, pendingEvents] = await Promise.all([
    prisma.organization.count({ where: { status: "VERIFIED" } }), prisma.user.count(), prisma.event.count({ where: { status: "PUBLISHED" } }), prisma.registration.count(), prisma.ticket.count({ where: { status: { notIn: ["CANCELLED", "REFUNDED"] } } }), prisma.qRCheckIn.count(), prisma.payment.count({ where: { status: "APPROVED" } }), prisma.payment.aggregate({ where: { status: "APPROVED" }, _sum: { amount: true } }), prisma.organization.count({ where: { status: "PENDING_VERIFICATION" } }), prisma.eventApproval.count({ where: { status: "PENDING" } }),
  ]);
  const metrics = [["Verified organizations", organizations], ["User accounts", users], ["Published events", events], ["Registrations", registrations], ["Active tickets", tickets], ["Attendance scans", attendance], ["Approved payments", payments], ["Pending organization reviews", pendingOrganizations], ["Pending event reviews", pendingEvents]] as const;
  return <main className="mx-auto min-h-screen max-w-6xl px-5 py-10"><Link href="/dashboard" className="text-sm font-semibold text-[var(--forest)]">← Dashboard</Link><p className="mt-10 text-xs font-bold tracking-[.18em] text-[var(--forest)]">PLATFORM ADMINISTRATION</p><h1 className="serif mt-2 text-4xl text-[var(--deep)]">Platform analytics</h1><p className="mt-2 text-sm text-[var(--muted)]">Aggregated platform activity. Organization-level privacy boundaries remain enforced for detailed records.</p><div className="mt-7 grid grid-cols-2 gap-3 md:grid-cols-3">{metrics.map(([label, value])=><div key={label} className="rounded-xl border border-[var(--line)] bg-white p-4"><p className="text-xs text-[var(--muted)]">{label}</p><b className="mt-2 block text-2xl text-[var(--deep)]">{value.toLocaleString()}</b></div>)}</div><section className="mt-6 rounded-xl border border-[var(--line)] bg-white p-5"><p className="text-xs text-[var(--muted)]">Verified payment volume</p><p className="mt-2 text-3xl font-semibold text-[var(--forest)]">ETB {Number(revenue._sum.amount || 0).toLocaleString()}</p></section></main>;
}

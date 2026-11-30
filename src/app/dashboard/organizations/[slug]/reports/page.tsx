import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireOrganizationRole } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function OrganizationReports({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const organization = await prisma.organization.findUnique({ where: { slug }, select: { id: true, name: true } });
  if (!organization) notFound();
  try { await requireOrganizationRole(organization.id, ["CHURCH_ADMIN", "PAYMENT_VERIFIER"]); } catch { redirect("/dashboard"); }
  const [eventCount, registrationCount, ticketCount, attendance, pendingPayments, approvedPayments, rejectedPayments, revenue, categoryCounts, waitlistCount] = await Promise.all([
    prisma.event.count({ where: { organizationId: organization.id } }),
    prisma.registration.count({ where: { organizationId: organization.id } }),
    prisma.ticket.count({ where: { organizationId: organization.id, status: { notIn: ["CANCELLED", "REFUNDED"] } } }),
    prisma.qRCheckIn.count({ where: { organizationId: organization.id } }),
    prisma.payment.count({ where: { organizationId: organization.id, status: "PENDING" } }),
    prisma.payment.count({ where: { organizationId: organization.id, status: "APPROVED" } }),
    prisma.payment.count({ where: { organizationId: organization.id, status: "REJECTED" } }),
    prisma.payment.aggregate({ where: { organizationId: organization.id, status: "APPROVED" }, _sum: { amount: true } }),
    prisma.registrationParticipant.groupBy({ by: ["ticketCategoryId"], where: { registration: { organizationId: organization.id } }, _count: { id: true } }),
    prisma.waitlistEntry.count({ where: { organizationId: organization.id, status: "WAITING" } }),
  ]);
  const categories = await prisma.ticketCategory.findMany({ where: { id: { in: categoryCounts.map(item => item.ticketCategoryId) } }, select: { id: true, name: true } });
  const categoryName = new Map(categories.map(category => [category.id, category.name]));
  const metrics = [["Events", eventCount], ["Registrations", registrationCount], ["Active tickets", ticketCount], ["Attendance", attendance], ["Pending payments", pendingPayments], ["Approved payments", approvedPayments], ["Rejected payments", rejectedPayments], ["Waiting list", waitlistCount]] as const;
  return <main className="mx-auto min-h-screen max-w-6xl px-5 py-8"><Link href={`/dashboard/organizations/${slug}`} className="text-sm font-semibold text-[var(--forest)]">← {organization.name}</Link><p className="mt-8 text-xs font-bold tracking-[.16em] text-[var(--forest)]">ORGANIZATION ANALYTICS</p><h1 className="serif mt-2 text-4xl text-[var(--deep)]">Reports</h1><div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">{metrics.map(([label, value]) => <div key={label} className="rounded-xl border border-[var(--line)] bg-white p-4"><p className="text-xs text-[var(--muted)]">{label}</p><b className="mt-2 block text-2xl text-[var(--deep)]">{value.toLocaleString()}</b></div>)}</div><section className="mt-5 rounded-xl border border-[var(--line)] bg-white p-5"><h2 className="serif text-2xl text-[var(--deep)]">Verified payment revenue</h2><p className="mt-2 text-3xl font-semibold text-[var(--forest)]">ETB {Number(revenue._sum.amount || 0).toLocaleString()}</p><p className="mt-1 text-xs leading-5 text-[var(--muted)]">This total includes only payments approved by an authorized verifier. Submitted amounts are not counted as revenue.</p></section><section className="mt-5 rounded-xl border border-[var(--line)] bg-white p-5"><h2 className="serif text-2xl text-[var(--deep)]">Ticket categories</h2><div className="mt-3 divide-y divide-[var(--line)]">{categoryCounts.map(category => <div key={category.ticketCategoryId} className="flex justify-between py-2 text-sm"><span>{categoryName.get(category.ticketCategoryId) || "Inactive category"}</span><b>{category._count.id}</b></div>)}{categoryCounts.length === 0 && <p className="py-3 text-sm text-[var(--muted)]">No registrations yet.</p>}</div></section><section className="mt-5 rounded-xl border border-[var(--line)] bg-white p-5"><h2 className="serif text-2xl text-[var(--deep)]">Download CSV reports</h2><div className="mt-4 flex flex-wrap gap-2">{[["Registrations and participants", "registrations"], ["Payment submissions", "payments"], ["Attendance", "attendance"], ["Refund records", "refunds"]].map(([label, type]) => <a key={type} href={`/api/organizations/${encodeURIComponent(slug)}/reports?type=${type}`} className="rounded-lg border border-[#d8ded8] px-4 py-2.5 text-sm font-semibold text-[var(--forest)]">{label} ↓</a>)}</div><p className="mt-3 text-xs text-[var(--muted)]">Exports include participant contact information and are restricted to authorized organization staff.</p></section></main>;
}

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireOrganizationRole } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function AuditLogPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ page?: string }> }) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const organization = await prisma.organization.findUnique({ where: { slug }, select: { id: true, name: true } });
  if (!organization) notFound();
  try { await requireOrganizationRole(organization.id, ["CHURCH_ADMIN"]); }
  catch { redirect(`/dashboard/organizations/${slug}`); }

  const pageSize = 50;
  const page = Math.max(1, Math.min(10000, Number.parseInt(query.page || "1", 10) || 1));
  const where = { organizationId: organization.id };
  const [total, rows] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({ where, include: { actor: { select: { name: true, email: true } } }, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
  ]);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const pageHref = (value: number) => `/dashboard/organizations/${slug}/audit?page=${value}`;

  return <main className="mx-auto min-h-screen max-w-6xl px-5 py-8">
    <Link href={`/dashboard/organizations/${slug}`} className="text-sm font-semibold text-[var(--forest)]">← {organization.name}</Link>
    <p className="mt-8 text-xs font-bold tracking-[.16em] text-[var(--forest)]">ORGANIZATION SECURITY</p>
    <h1 className="serif mt-2 text-4xl text-[var(--deep)]">Audit log</h1>
    <p className="mt-2 text-sm text-[var(--muted)]">A record of organization actions and review decisions. {total.toLocaleString()} entries.</p>
    <div className="mt-6 overflow-hidden rounded-xl border border-[var(--line)] bg-white">
      <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm">
        <thead className="bg-[#fafbf9] text-[10px] uppercase tracking-wider text-[var(--muted)]"><tr><th className="p-3">When</th><th className="p-3">Action</th><th className="p-3">Actor</th><th className="p-3">Record</th><th className="p-3">Details</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.id} className="border-t border-[var(--line)] align-top"><td className="whitespace-nowrap p-3">{row.createdAt.toLocaleString()}</td><td className="p-3 font-semibold text-[var(--deep)]">{row.action.replaceAll("_", " ")}</td><td className="p-3">{row.actor?.name || "System"}{row.actor?.email && <small className="block text-xs text-[var(--muted)]">{row.actor.email}</small>}</td><td className="p-3">{row.targetType}{row.targetId && <small className="block font-mono text-[10px] text-[var(--muted)]">{row.targetId}</small>}</td><td className="max-w-sm whitespace-pre-wrap break-words p-3 text-xs text-[var(--muted)]">{row.metadata ? JSON.stringify(row.metadata) : "—"}</td></tr>)}
        {!rows.length && <tr><td colSpan={5} className="p-10 text-center text-sm text-[var(--muted)]">No audit entries recorded yet.</td></tr>}</tbody>
      </table></div>
    </div>
    {pages > 1 && <nav aria-label="Audit log pages" className="mt-4 flex items-center justify-between"><Link aria-disabled={page <= 1} className={`rounded-lg border px-4 py-2 text-sm font-semibold ${page <= 1 ? "pointer-events-none opacity-40" : "border-[#d8ded8] text-[var(--deep)]"}`} href={pageHref(page - 1)}>← Previous</Link><span className="text-sm text-[var(--muted)]">Page {page} of {pages}</span><Link aria-disabled={page >= pages} className={`rounded-lg border px-4 py-2 text-sm font-semibold ${page >= pages ? "pointer-events-none opacity-40" : "border-[#d8ded8] text-[var(--deep)]"}`} href={pageHref(page + 1)}>Next →</Link></nav>}
    <p className="mt-5 text-xs text-[var(--muted)]">Only church administrators can view this organization’s audit history.</p>
  </main>;
}

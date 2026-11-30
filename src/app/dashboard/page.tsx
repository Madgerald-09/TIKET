import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import SignOutButton from "./sign-out-button";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await getCurrentSession();
  if (!session || session.user.banned) redirect("/login");
  const memberships = await prisma.organizationMember.findMany({
    where: { userId: session.user.id, status: "ACTIVE" },
    include: { organization: { select: { id: true, name: true, slug: true, status: true } } },
    orderBy: { createdAt: "asc" },
  });
  const pendingOrganizations = session.user.systemRole === "SUPER_ADMIN" ? await prisma.organizationVerification.count({ where: { status: "PENDING" } }) : 0;
  const pendingEvents = session.user.systemRole === "SUPER_ADMIN" ? await prisma.eventApproval.count({ where: { status: "PENDING" } }) : 0;
  return <main className="mx-auto min-h-screen max-w-5xl px-5 py-10"><header className="flex items-center justify-between"><Link href="/" className="font-bold text-[var(--deep)]">TIKÉT</Link><SignOutButton/></header><p className="mt-12 text-xs font-bold tracking-[.18em] text-[var(--forest)]">ORGANIZER WORKSPACE</p><h1 className="serif mt-2 text-4xl text-[var(--deep)]">Welcome, {session.user.name}</h1><p className="mt-2 text-[var(--muted)]">Your role and organization access are verified from the server.</p>
    {session.user.systemRole === "SUPER_ADMIN" && <div className="mt-7 rounded-xl border border-[var(--gold)] bg-[#fff9e7] p-5"><b className="text-[var(--deep)]">Platform administrator</b><p className="mt-1 text-sm text-[var(--muted)]">Super-administrator access is active.</p><div className="mt-4 flex flex-wrap gap-2"><Link href="/admin" className="inline-flex rounded-lg bg-[var(--deep)] px-4 py-2.5 text-sm font-semibold text-white">Open platform admin</Link><Link href="/admin/organizations" className="inline-flex rounded-lg border border-[var(--deep)] px-4 py-2.5 text-sm font-semibold text-[var(--deep)]">Review organizations <span className="ml-2 rounded-full bg-[var(--gold)] px-2 text-[var(--deep)]">{pendingOrganizations}</span></Link><Link href="/admin/events" className="inline-flex rounded-lg border border-[var(--deep)] px-4 py-2.5 text-sm font-semibold text-[var(--deep)]">Review events <span className="ml-2 rounded-full bg-[var(--gold)] px-2 text-[var(--deep)]">{pendingEvents}</span></Link><Link href="/admin/administrators" className="inline-flex rounded-lg border border-[var(--deep)] px-4 py-2.5 text-sm font-semibold text-[var(--deep)]">Administrators</Link><Link href="/admin/settings" className="inline-flex rounded-lg border border-[var(--deep)] px-4 py-2.5 text-sm font-semibold text-[var(--deep)]">Settings</Link><Link href="/admin/analytics" className="inline-flex rounded-lg border border-[var(--deep)] px-4 py-2.5 text-sm font-semibold text-[var(--deep)]">Analytics</Link></div></div>}
    <div className="mt-8 grid gap-4 md:grid-cols-2">{memberships.map(({ organization, role }) => <article key={organization.id} className="rounded-xl border border-[var(--line)] bg-white p-5"><div className="flex items-center justify-between gap-2"><h2 className="serif text-xl text-[var(--deep)]">{organization.name}</h2><span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${organization.status === "VERIFIED" ? "bg-[#e2f2e7] text-[#287044]" : "bg-[#fff4d7] text-[#866314]"}`}>{organization.status.replaceAll("_", " ")}</span></div><p className="mt-2 text-sm text-[var(--muted)]">Your role: {role.replaceAll("_", " ")}</p>{organization.status === "VERIFIED"&&<Link href={`/dashboard/organizations/${organization.slug}`} className="mt-4 inline-flex rounded-lg bg-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-white">Open workspace →</Link>}{organization.status !== "VERIFIED" && <p className="mt-4 rounded-lg bg-[#f5f2e9] p-3 text-xs leading-5 text-[#5b6257]">This organization is under review. Event submission will unlock after verification.</p>}</article>)}{memberships.length===0 && <div className="rounded-xl border border-dashed border-[#cfd8d0] bg-white p-8"><h2 className="serif text-xl text-[var(--deep)]">No organization access yet</h2><p className="mt-2 text-sm text-[var(--muted)]">Register an organization or wait for an administrator to invite you.</p><Link href="/register" className="mt-4 inline-block rounded-lg bg-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-white">Register organization</Link></div>}</div>
  </main>;
}

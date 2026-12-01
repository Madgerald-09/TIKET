import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import SignOutButton from "./sign-out-button";
import { recoverRegistration } from "./actions";

export const dynamic = "force-dynamic";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ recovery?: string; view?: string }> }) {
  const session = await getCurrentSession();
  if (!session || session.user.banned) redirect("/login");

  const memberships = await prisma.organizationMember.findMany({
    where: { userId: session.user.id, status: "ACTIVE" },
    include: { organization: { select: { id: true, name: true, slug: true, status: true } } },
    orderBy: { createdAt: "asc" },
  });
  const { recovery, view } = await searchParams;

  if (memberships.length === 0 || view === "participant") {
    return (
      <ParticipantDashboard
        name={session.user.name}
        recoveryFailed={recovery === "failed"}
        hasOrganizationAccess={memberships.length > 0}
      />
    );
  }

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-5 py-10">
      <header className="flex items-center justify-between">
        <Link href="/" className="font-bold text-[var(--deep)]">TIKÉT</Link>
        <div className="flex items-center gap-3">
          <Link href="/dashboard?view=participant" className="rounded-lg border border-[#d8ded8] px-3 py-2 text-sm font-semibold text-[var(--deep)]">
            My tickets
          </Link>
          <SignOutButton />
        </div>
      </header>
      <p className="mt-12 text-xs font-bold tracking-[.18em] text-[var(--forest)]">ORGANIZATION WORKSPACES</p>
      <h1 className="serif mt-2 text-4xl text-[var(--deep)]">Welcome, {session.user.name}</h1>
      <p className="mt-2 text-[var(--muted)]">Choose an organization to manage its events and operations.</p>
      <div className="mt-8 grid gap-4 md:grid-cols-2">
        {memberships.map(({ organization, role }) => (
          <article key={organization.id} className="rounded-xl border border-[var(--line)] bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="serif text-xl text-[var(--deep)]">{organization.name}</h2>
              <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${organization.status === "VERIFIED" ? "bg-[#e2f2e7] text-[#287044]" : "bg-[#fff4d7] text-[#866314]"}`}>
                {organization.status.replaceAll("_", " ")}
              </span>
            </div>
            <p className="mt-2 text-sm text-[var(--muted)]">Your role: {role.replaceAll("_", " ")}</p>
            {organization.status === "VERIFIED" ? (
              <Link href={`/dashboard/organizations/${organization.slug}`} className="mt-4 inline-flex rounded-lg bg-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-white">
                Open workspace →
              </Link>
            ) : (
              <p className="mt-4 rounded-lg bg-[#f5f2e9] p-3 text-xs leading-5 text-[#5b6257]">
                This organization is under review. Event submission will unlock after verification.
              </p>
            )}
          </article>
        ))}
        <article className="rounded-xl border border-dashed border-[#cfd8d0] bg-white p-5">
          <h2 className="serif text-xl text-[var(--deep)]">Need another organization?</h2>
          <p className="mt-2 text-sm text-[var(--muted)]">Submit a church or organization for platform verification.</p>
          <Link href="/register" className="mt-4 inline-flex rounded-lg border border-[#d8ded8] px-4 py-2.5 text-sm font-semibold text-[var(--deep)]">
            Register an organization
          </Link>
        </article>
      </div>
    </main>
  );
}

function ParticipantDashboard({
  name,
  recoveryFailed,
  hasOrganizationAccess,
}: {
  name: string;
  recoveryFailed: boolean;
  hasOrganizationAccess: boolean;
}) {
  return (
    <main className="mx-auto min-h-screen max-w-5xl px-5 py-10">
      <header className="flex items-center justify-between">
        <Link href="/" className="font-bold text-[var(--deep)]">TIKÉT</Link>
        <div className="flex items-center gap-3">
          {hasOrganizationAccess && (
            <Link href="/dashboard" className="rounded-lg border border-[#d8ded8] px-3 py-2 text-sm font-semibold text-[var(--deep)]">
              Organization workspaces
            </Link>
          )}
          <SignOutButton />
        </div>
      </header>
      <p className="mt-12 text-xs font-bold tracking-[.18em] text-[var(--forest)]">PARTICIPANT DASHBOARD</p>
      <h1 className="serif mt-2 text-4xl text-[var(--deep)]">Welcome, {name}</h1>
      <p className="mt-2 text-[var(--muted)]">Find your event registrations, payment status, and digital tickets.</p>
      <div className="mt-8 grid gap-5 md:grid-cols-[1.2fr_.8fr]">
        <section className="rounded-xl border border-[var(--line)] bg-white p-5 md:p-6">
          <h2 className="serif text-2xl text-[var(--deep)]">Recover a registration</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
            Enter the registration reference and the phone number used when booking. We’ll take you to its payment status and tickets.
          </p>
          <form action={recoverRegistration} className="mt-5 space-y-4">
            <label className="block text-sm font-medium text-[#4b5750]">
              Registration reference
              <input name="reference" required autoComplete="off" placeholder="TK-2026-0123456789ABCDEF01234567" className="mt-1.5 h-11 w-full rounded-lg border border-[#dce2dc] px-3 font-mono text-sm outline-none focus:border-[var(--forest)]" />
            </label>
            <label className="block text-sm font-medium text-[#4b5750]">
              Registration phone number
              <input name="phone" type="tel" required autoComplete="tel" className="mt-1.5 h-11 w-full rounded-lg border border-[#dce2dc] px-3 outline-none focus:border-[var(--forest)]" />
            </label>
            {recoveryFailed && <p role="alert" className="rounded-lg bg-[#fbe8e5] p-3 text-sm text-[#a64239]">We couldn’t find a registration matching those details. Check them and try again.</p>}
            <button className="rounded-lg bg-[var(--forest)] px-4 py-3 text-sm font-semibold text-white">Find my registration</button>
          </form>
        </section>
        <aside className="rounded-xl bg-[var(--deep)] p-5 text-white md:p-6">
          <p className="text-xs font-bold tracking-[.16em] text-[var(--gold)]">DISCOVER</p>
          <h2 className="serif mt-2 text-2xl">Your next gathering awaits.</h2>
          <p className="mt-2 text-sm leading-6 text-[#d5e2dc]">Browse church trips, conferences, retreats, and community events.</p>
          <Link href="/#events" className="mt-5 inline-flex rounded-lg bg-[var(--gold)] px-4 py-2.5 text-sm font-semibold text-[var(--deep)]">
            Explore events →
          </Link>
        </aside>
      </div>
    </main>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import SignOutButton from "./sign-out-button";
import { recoverRegistration } from "./actions";
import { respondToOrganizationInfo } from "@/app/organization-actions";

export const dynamic = "force-dynamic";

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ recovery?: string; view?: string; organization?: string }> }) {
  const session = await getCurrentSession();
  if (!session || session.user.banned) redirect("/login");
  if (!session.user.emailVerified) redirect("/login?verify=1");

  const unreadNotificationCount = await prisma.notification.count({
    where: { userId: session.user.id, readAt: null },
  });
  const memberships = await prisma.organizationMember.findMany({
    where: { userId: session.user.id, status: "ACTIVE" },
    include: {
      organization: {
        select: {
          id: true,
          name: true,
          slug: true,
          status: true,
          description: true,
          email: true,
          phone: true,
          address: true,
          verificationRequests: {
            orderBy: { submittedAt: "desc" },
            take: 1,
            select: { id: true, status: true, reviewNote: true, submittedAt: true },
          },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });
  const { recovery, view, organization: organizationNotice } = await searchParams;

  if (memberships.length === 0 || view === "participant") {
    const upcomingEvents = await prisma.event.findMany({
      where: {
        status: "PUBLISHED",
        organization: { status: "VERIFIED" },
        startsAt: { gte: new Date() },
      },
      select: {
        name: true,
        slug: true,
        startsAt: true,
        location: true,
        organization: { select: { name: true } },
        ticketCategories: {
          where: { active: true },
          orderBy: { price: "asc" },
          take: 1,
          select: { price: true },
        },
      },
      orderBy: { startsAt: "asc" },
      take: 3,
    });

    return (
      <ParticipantDashboard
        name={session.user.name}
        recoveryFailed={recovery === "failed"}
        hasOrganizationAccess={memberships.length > 0}
        unreadNotificationCount={unreadNotificationCount}
        upcomingEvents={upcomingEvents}
      />
    );
  }

  return (
    <main className="mx-auto min-h-screen max-w-5xl px-5 py-10">
      <header className="flex items-center justify-between">
        <Link href="/" className="font-bold text-[var(--deep)]">TIKÉT</Link>
        <div className="flex items-center gap-3">
          <Link href="/notifications" className="rounded-lg border border-[#d8ded8] px-3 py-2 text-sm font-semibold text-[var(--deep)]">
            Notifications{unreadNotificationCount ? ` (${unreadNotificationCount})` : ""}
          </Link>
          <Link href="/dashboard?view=participant" className="rounded-lg border border-[#d8ded8] px-3 py-2 text-sm font-semibold text-[var(--deep)]">
            My tickets
          </Link>
          <SignOutButton />
        </div>
      </header>
      <p className="mt-12 text-xs font-bold tracking-[.18em] text-[var(--forest)]">ORGANIZATION WORKSPACES</p>
      <h1 className="serif mt-2 text-4xl text-[var(--deep)]">Welcome, {session.user.name}</h1>
      <p className="mt-2 text-[var(--muted)]">Choose an organization to manage its events and operations.</p>
      {organizationNotice === "updated" && <p role="status" className="mt-5 rounded-lg bg-[#e6f3e8] p-3 text-sm text-[#287044]">Your updated details were sent to the administrator. The application is back in review.</p>}
      {organizationNotice === "invalid" && <p role="alert" className="mt-5 rounded-lg bg-[#fbe8e5] p-3 text-sm text-[#a64239]">Check the organization details and try again.</p>}
      {organizationNotice === "not-requested" && <p role="status" className="mt-5 rounded-lg bg-[#fff4d7] p-3 text-sm text-[#866314]">That information request is no longer open. Refresh the dashboard to see the latest status.</p>}
      {organizationNotice === "not-authorized" && <p role="alert" className="mt-5 rounded-lg bg-[#fbe8e5] p-3 text-sm text-[#a64239]">Only an active organization administrator can submit this response.</p>}
      <div className="mt-8 grid gap-4 md:grid-cols-2">
        {memberships.map(({ organization, role }) => {
          const review = organization.verificationRequests[0];
          const needsInfo = review?.status === "MORE_INFO_REQUESTED";
          const rejected = organization.status === "REJECTED";
          const statusStyle = organization.status === "VERIFIED"
            ? "bg-[#e2f2e7] text-[#287044]"
            : needsInfo
              ? "bg-[#fff4d7] text-[#866314]"
              : rejected || organization.status === "SUSPENDED"
                ? "bg-[#fbe8e5] text-[#a64239]"
                : "bg-[#fff4d7] text-[#866314]";

          return (
          <article key={organization.id} className="rounded-xl border border-[var(--line)] bg-white p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="serif text-xl text-[var(--deep)]">{organization.name}</h2>
              <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${statusStyle}`}>
                {needsInfo ? "ACTION REQUIRED" : organization.status.replaceAll("_", " ")}
              </span>
            </div>
            <p className="mt-2 text-sm text-[var(--muted)]">Your role: {role.replaceAll("_", " ")}</p>
            {organization.status === "VERIFIED" ? (
              <Link href={`/dashboard/organizations/${organization.slug}`} className="mt-4 inline-flex rounded-lg bg-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-white">
                Open workspace →
              </Link>
            ) : needsInfo ? (
              <div className="mt-4 rounded-lg border border-[#eadba6] bg-[#fff9e7] p-4">
                <p className="text-sm font-semibold text-[#6c551b]">The administrator needs more information</p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#5b6257]">{review.reviewNote || "Please update the organization details below."}</p>
                <form action={respondToOrganizationInfo} className="mt-4 space-y-3 border-t border-[#eadba6] pt-4">
                  <input type="hidden" name="organizationId" value={organization.id} />
                  <label className="block text-sm font-medium text-[#4b5750]">Organization name
                    <input name="name" required minLength={3} maxLength={120} defaultValue={organization.name} className="mt-1 block w-full rounded-lg border border-[#dce2dc] bg-white px-3 py-2" />
                  </label>
                  <label className="block text-sm font-medium text-[#4b5750]">Contact email
                    <input name="email" type="email" defaultValue={organization.email || ""} className="mt-1 block w-full rounded-lg border border-[#dce2dc] bg-white px-3 py-2" />
                  </label>
                  <label className="block text-sm font-medium text-[#4b5750]">Contact phone
                    <input name="phone" type="tel" required minLength={7} maxLength={32} defaultValue={organization.phone || ""} className="mt-1 block w-full rounded-lg border border-[#dce2dc] bg-white px-3 py-2" />
                  </label>
                  <label className="block text-sm font-medium text-[#4b5750]">Address
                    <input name="address" required minLength={3} maxLength={240} defaultValue={organization.address || ""} className="mt-1 block w-full rounded-lg border border-[#dce2dc] bg-white px-3 py-2" />
                  </label>
                  <label className="block text-sm font-medium text-[#4b5750]">Description
                    <textarea name="description" maxLength={2000} rows={3} defaultValue={organization.description} className="mt-1 block w-full rounded-lg border border-[#dce2dc] bg-white px-3 py-2" />
                  </label>
                  <button className="w-full rounded-lg bg-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-white">Submit updated details for review</button>
                </form>
              </div>
            ) : rejected ? (
              <div className="mt-4 rounded-lg bg-[#fbe8e5] p-3 text-sm leading-6 text-[#a64239]">
                <b>The application was rejected.</b>
                {review?.reviewNote && <p className="mt-1 whitespace-pre-wrap">{review.reviewNote}</p>}
              </div>
            ) : (
              <p className="mt-4 rounded-lg bg-[#f5f2e9] p-3 text-xs leading-5 text-[#5b6257]">
                {review?.reviewNote
                  ? `Your updated details have been submitted. The administrator is reviewing them. Previous request: ${review.reviewNote}`
                  : "This organization is under review. Event submission will unlock after verification."}
              </p>
            )}
          </article>
          );
        })}
        <article className="rounded-xl border border-dashed border-[#cfd8d0] bg-white p-5">
          <h2 className="serif text-xl text-[var(--deep)]">Need another organization?</h2>
          <p className="mt-2 text-sm text-[var(--muted)]">Submit a church or organization for platform verification.</p>
          <Link href="/register?newOrganization=1" className="mt-4 inline-flex rounded-lg border border-[#d8ded8] px-4 py-2.5 text-sm font-semibold text-[var(--deep)]">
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
  unreadNotificationCount,
  upcomingEvents,
}: {
  name: string;
  recoveryFailed: boolean;
  hasOrganizationAccess: boolean;
  unreadNotificationCount: number;
  upcomingEvents: {
    name: string;
    slug: string;
    startsAt: Date;
    location: string;
    organization: { name: string };
    ticketCategories: { price: unknown }[];
  }[];
}) {
  return (
    <main className="mx-auto min-h-screen max-w-5xl px-5 py-10">
      <header className="flex items-center justify-between">
        <Link href="/" className="font-bold text-[var(--deep)]">TIKÉT</Link>
        <div className="flex items-center gap-3">
          <Link href="/notifications" className="rounded-lg border border-[#d8ded8] px-3 py-2 text-sm font-semibold text-[var(--deep)]">
            Notifications{unreadNotificationCount ? ` (${unreadNotificationCount})` : ""}
          </Link>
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
          <p className="text-xs font-bold tracking-[.16em] text-[var(--forest)]">YOUR REGISTRATIONS</p>
          <h2 className="serif mt-2 text-2xl text-[var(--deep)]">Find a booking or ticket</h2>
          <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
            Enter your registration reference and booking phone number to view payment status, event details, and tickets.
          </p>
          <form action={recoverRegistration} className="mt-5 space-y-4">
            <label className="block text-sm font-medium text-[#4b5750]">
              Registration reference
              <input name="reference" required autoComplete="off" placeholder="TK-2026-0123456789ABCDEF01234567" className="mt-1.5 h-11 w-full rounded-lg border border-[#dce2dc] px-3 font-mono text-sm outline-none focus:border-[var(--forest)]" />
            </label>
            <label className="block text-sm font-medium text-[#4b5750]">
              Booking phone number
              <input name="phone" type="tel" required autoComplete="tel" className="mt-1.5 h-11 w-full rounded-lg border border-[#dce2dc] px-3 outline-none focus:border-[var(--forest)]" />
            </label>
            {recoveryFailed && <p role="alert" className="rounded-lg bg-[#fbe8e5] p-3 text-sm text-[#a64239]">We couldn’t find a registration matching those details. Check them and try again.</p>}
            <button className="rounded-lg bg-[var(--forest)] px-4 py-3 text-sm font-semibold text-white">View my registration</button>
          </form>
        </section>

        <div className="grid content-start gap-4">
          <aside className="rounded-xl border border-[#eadba6] bg-[#fff9e7] p-5">
            <p className="text-xs font-bold tracking-[.16em] text-[#866314]">FOR ORGANIZERS</p>
            <h2 className="serif mt-2 text-2xl text-[var(--deep)]">
              {hasOrganizationAccess ? "Add another organization" : "Apply for an organization"}
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#5b6257]">
              Submit a church or organization for approval. It will be linked to this account.
            </p>
            <Link href={hasOrganizationAccess ? "/register?newOrganization=1" : "/register"} className="mt-4 inline-flex rounded-lg bg-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-white">
              Start organization application →
            </Link>
          </aside>

          <aside className="rounded-xl bg-[var(--deep)] p-5 text-white">
            <p className="text-xs font-bold tracking-[.16em] text-[var(--gold)]">DISCOVER</p>
            <h2 className="serif mt-2 text-2xl">Your next gathering awaits.</h2>
            <p className="mt-2 text-sm leading-6 text-[#d5e2dc]">Browse church trips, conferences, retreats, and community events.</p>
            <Link href="/#events" className="mt-4 inline-flex rounded-lg bg-[var(--gold)] px-4 py-2.5 text-sm font-semibold text-[var(--deep)]">
              Explore all events →
            </Link>
          </aside>
        </div>
      </div>

      <section className="mt-10" aria-labelledby="upcoming-events-heading">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold tracking-[.16em] text-[var(--forest)]">UPCOMING</p>
            <h2 id="upcoming-events-heading" className="serif mt-1 text-2xl text-[var(--deep)]">Events you can join</h2>
          </div>
          <Link href="/#events" className="text-sm font-semibold text-[var(--forest)] hover:underline">Browse all events →</Link>
        </div>

        {upcomingEvents.length > 0 ? (
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {upcomingEvents.map(event => (
              <article key={event.slug} className="rounded-xl border border-[var(--line)] bg-white p-4 shadow-sm">
                <p className="text-xs font-medium text-[var(--forest)]">{event.organization.name}</p>
                <h3 className="serif mt-1 text-xl text-[var(--deep)]">{event.name}</h3>
                <p className="mt-3 text-sm text-[var(--muted)]">
                  {event.startsAt.toLocaleDateString("en", { dateStyle: "medium" })}
                </p>
                <p className="mt-1 text-sm text-[var(--muted)]">{event.location}</p>
                {event.ticketCategories[0] && (
                  <p className="mt-3 text-sm font-semibold text-[var(--forest)]">
                    {Number(event.ticketCategories[0].price) === 0
                      ? "Free"
                      : `From ETB ${Number(event.ticketCategories[0].price).toLocaleString()}`}
                  </p>
                )}
                <Link href={`/events/${event.slug}`} className="mt-4 inline-flex rounded-lg border border-[#d8ded8] px-3 py-2 text-sm font-semibold text-[var(--deep)]">
                  View event
                </Link>
              </article>
            ))}
          </div>
        ) : (
          <div className="mt-4 rounded-xl border border-dashed border-[#cfd8d0] bg-white p-6 text-sm text-[var(--muted)]">
            No published upcoming events yet. Check back soon or browse all events.
          </div>
        )}
      </section>
    </main>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  CircleHelp,
  ClipboardList,
  Compass,
  CreditCard,
  HeartHandshake,
  Languages,
  Settings2,
  ShieldCheck,
  TicketCheck,
  UserCog,
  Users,
  WalletCards,
  RotateCcw,
} from "lucide-react";
import { requireSystemAdministrator } from "@/lib/authorization";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";
import { prisma } from "@/lib/prisma";
import { getRequestLocale } from "@/lib/locale";
import { translate } from "@/lib/i18n";

export const dynamic = "force-dynamic";

export default async function PlatformAdminPage() {
  let actor: Awaited<ReturnType<typeof requireSystemAdministrator>>;
  try {
    actor = await requireSystemAdministrator();
  } catch {
    redirect("/admin/login");
  }

  const locale = await getRequestLocale();
  const [
    eventCount,
    userCount,
    unread,
    pendingPayments,
    pendingRefunds,
    customerServiceRequests,
    bookingCount,
    confirmedBookings,
  ] = await Promise.all([
    prisma.event.count({ where: { organizationId: PLATFORM_ORGANIZATION_ID, archivedAt: null } }),
    prisma.user.count(),
    prisma.notification.count({ where: { userId: actor.id, readAt: null } }),
    prisma.payment.count({ where: { organizationId: PLATFORM_ORGANIZATION_ID, status: "PENDING" } }),
    prisma.refund.count({ where: { organizationId: PLATFORM_ORGANIZATION_ID, status: { in: ["PENDING", "MORE_INFO_REQUESTED"] } } }),
    prisma.supportRequest.count({ where: { status: { not: "RESOLVED" } } }),
    prisma.registration.count({ where: { organizationId: PLATFORM_ORGANIZATION_ID, status: { in: ["APPROVED", "REFUNDED"] } } }),
    prisma.registration.count({ where: { organizationId: PLATFORM_ORGANIZATION_ID, status: "APPROVED" } }),
  ]);

  const sections = [
    { href: "/admin/events", title: translate(locale, "events"), description: translate(locale, "createEvents"), count: eventCount, icon: CalendarDays },
    { href: "/admin/events?type=trips", title: translate(locale, "trips"), description: translate(locale, "manageTrips"), icon: Compass },
    { href: "/admin/events?type=charity", title: translate(locale, "charity"), description: translate(locale, "manageCharity"), icon: HeartHandshake },
    { href: "/admin/bookings", title: "Bookings", description: "View all confirmed event bookings.", count: bookingCount, icon: TicketCheck },
    { href: "/admin/payments", title: translate(locale, "paymentVerification"), description: translate(locale, "checkPayments"), count: pendingPayments, icon: CreditCard },
    { href: "/admin/refunds", title: "Refund requests", description: "Review customer refund requests and record outcomes.", count: pendingRefunds, icon: RotateCcw },
    { href: "/admin/users", title: translate(locale, "users"), description: translate(locale, "reviewUsers"), count: userCount, icon: Users },
    { href: "/admin/payment-settings", title: translate(locale, "paymentSettings"), description: translate(locale, "eventSpecificPayments"), icon: WalletCards },
    { href: "/admin/analytics", title: "Analytics", description: "View platform activity and performance.", icon: BarChart3 },
    { href: "/admin/administrators", title: "Administrators", description: "Manage platform administrator access.", icon: UserCog },
    { href: "/admin/audit", title: translate(locale, "auditHistory"), description: translate(locale, "auditDescription"), icon: ClipboardList },
    { href: "/admin/support", title: "Customer service", description: "Read customer requests and send replies.", count: customerServiceRequests, icon: CircleHelp },
    { href: "/admin/settings#language", title: translate(locale, "languageSettings"), description: translate(locale, "defaultLanguageDescription"), icon: Languages },
    { href: "/admin/settings", title: translate(locale, "platformSettings"), description: translate(locale, "publicSiteSupport"), icon: Settings2 },
  ];

  return (
    <main className="admin-content mx-auto min-h-screen max-w-6xl px-4 py-5 sm:px-5 sm:py-7 md:px-8 md:py-10">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold tracking-[.18em] text-[var(--forest)]">{translate(locale, "platformControlCenter")}</p>
          <h1 className="serif mt-2 text-3xl text-[var(--deep)] sm:text-4xl md:text-5xl">{translate(locale, "administration")}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted)]">{translate(locale, "managePlatform")}</p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/notifications" className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm font-semibold text-[var(--deep)]">
            Notifications{unread > 0 ? ` (${unread})` : ""}
          </Link>
          <span className="inline-flex items-center gap-2 rounded-full bg-[#fff4d7] px-3 py-2 text-xs font-bold text-[#755913]">
            <ShieldCheck size={15} /> {translate(locale, "superAdmin")}
          </span>
        </div>
      </header>

      <section className="relative mt-6 overflow-hidden rounded-3xl bg-[var(--deep)] p-4 text-white shadow-[0_20px_55px_rgba(8,47,44,.16)] sm:mt-7 sm:p-6 md:p-8">
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-2/3 opacity-25" style={{ backgroundImage: "radial-gradient(var(--gold) 1.2px,transparent 1.4px)", backgroundSize: "24px 24px", maskImage: "linear-gradient(to left,black,transparent)" }} />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="text-xs font-bold tracking-[.16em] text-[var(--gold)]">{translate(locale, "platformTools")}</p>
            <h2 className="serif mt-2 text-2xl md:text-3xl">{translate(locale, "administration")}</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href="/admin/events/new" className="rounded-xl bg-[var(--gold)] px-4 py-2.5 text-sm font-bold text-[var(--deep)] transition hover:bg-white">
              Create event
            </Link>
            <Link href="/admin/payments" className="rounded-xl border border-white/25 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10">
              Review payments
            </Link>
          </div>
        </div>
        <div className="relative mt-5 grid grid-cols-2 gap-2 sm:mt-6 sm:gap-3 sm:grid-cols-4">
          <Metric label={translate(locale, "events")} value={eventCount} />
          <Metric label="Bookings" value={bookingCount} />
          <Metric label={translate(locale, "confirmedBookings")} value={confirmedBookings} />
          <Metric label={translate(locale, "paymentsToReview")} value={pendingPayments} />
        </div>
      </section>

      <section className="mt-8">
        <div>
          <p className="text-xs font-bold tracking-[.16em] text-[var(--forest)]">{translate(locale, "platformTools")}</p>
          <h2 className="serif mt-1 text-2xl text-[var(--deep)]">Manage your platform</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">Choose a workspace below or use the navigation to move between admin sections.</p>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {sections.map(({ href, title, description, count, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="admin-workspace-link group p-4 sm:p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="grid size-11 place-items-center rounded-xl bg-[#eef4ee] text-[var(--forest)]">
                  <Icon size={21} />
                </span>
                {count !== undefined && (
                  <span className="rounded-full bg-[#f5f2e9] px-2.5 py-1 text-[11px] font-semibold text-[#5b6257]">
                    {count.toLocaleString()}
                  </span>
                )}
              </div>
              <h3 className="serif mt-4 text-xl text-[var(--deep)]">{title}</h3>
              <p className="mt-2 min-h-10 text-sm leading-5 text-[var(--muted)]">{description}</p>
              <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-[var(--forest)]">
                {translate(locale, "open")} <ArrowRight size={15} className="transition group-hover:translate-x-1" />
              </span>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="admin-metric">
      <p className="text-xs text-[#c8d9d1]">{label}</p>
      <b className="mt-1 block text-2xl">{value.toLocaleString()}</b>
    </div>
  );
}

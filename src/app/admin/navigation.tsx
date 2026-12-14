"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Building2,
  CalendarDays,
  CircleHelp,
  ClipboardList,
  CreditCard,
  Settings2,
  ShieldCheck,
  TicketCheck,
  UserCog,
  Users,
  WalletCards,
} from "lucide-react";

const items = [
  { href: "/admin", label: "Overview", Icon: ShieldCheck },
  { href: "/admin/events", label: "Events", Icon: CalendarDays },
  { href: "/admin/bookings", label: "Bookings", Icon: TicketCheck },
  { href: "/admin/payments", label: "Payment review", Icon: CreditCard },
  { href: "/admin/payment-settings", label: "Payment settings", Icon: WalletCards },
  { href: "/admin/organizations", label: "Organizations", Icon: Building2 },
  { href: "/admin/users", label: "Users", Icon: Users },
  { href: "/admin/analytics", label: "Analytics", Icon: BarChart3 },
  { href: "/admin/audit", label: "Audit history", Icon: ClipboardList },
  { href: "/admin/support", label: "Support", Icon: CircleHelp },
  { href: "/admin/administrators", label: "Administrators", Icon: UserCog },
  { href: "/admin/settings", label: "Settings", Icon: Settings2 },
] as const;

export default function AdminNavigation({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const creatingEvent = pathname === "/admin/events/new";
  const isActive = (href: string) =>
    href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-white/95 backdrop-blur">
        <div className="mx-auto flex min-h-[68px] max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <Link href="/admin" className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-[var(--deep)] text-[var(--gold)]">
              <ShieldCheck size={21} />
            </span>
            <span>
              <span className="block text-sm font-extrabold tracking-[.12em] text-[var(--deep)]">TIKÉT</span>
              <span className="block text-[11px] text-[var(--muted)]">Platform administration</span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="hidden rounded-lg border border-[var(--line)] px-3 py-2 text-sm font-semibold text-[var(--deep)] transition hover:bg-[#f5f7f3] sm:inline-flex"
            >
              View website
            </Link>
            <Link
              href="/admin/events/new"
              aria-current={creatingEvent ? "page" : undefined}
              className={`rounded-lg px-3 py-2 text-sm font-semibold text-white transition ${
                creatingEvent
                  ? "bg-[var(--deep)] shadow-inner ring-2 ring-[var(--gold)]"
                  : "bg-[var(--forest)] hover:bg-[var(--deep)]"
              }`}
            >
              Create event
            </Link>
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-[1600px] md:flex">
        <nav
          aria-label="Administration"
          className="border-b border-[var(--line)] bg-white px-3 py-3 md:sticky md:top-[68px] md:h-[calc(100vh-68px)] md:w-60 md:shrink-0 md:overflow-y-auto md:border-b-0 md:border-r md:px-4 md:py-6"
        >
          <p className="mb-3 hidden px-3 text-[10px] font-bold uppercase tracking-[.16em] text-[var(--muted)] md:block">
            Workspace
          </p>
          <div className="flex gap-1 overflow-x-auto md:flex-col">
            {items.map(({ href, label, Icon }) => {
              const active = isActive(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-semibold transition md:w-full ${
                    active
                      ? "bg-[#edf5ef] text-[var(--forest)]"
                      : "text-[var(--muted)] hover:bg-[#f5f7f3] hover:text-[var(--deep)]"
                  }`}
                >
                  <Icon size={17} />
                  {label}
                </Link>
              );
            })}
          </div>
        </nav>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </>
  );
}

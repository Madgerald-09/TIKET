"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BarChart3,
  CalendarDays,
  CircleHelp,
  ClipboardList,
  CreditCard,
  Settings2,
  ShieldCheck,
  TicketCheck,
  QrCode,
  UserCog,
  WalletCards,
  RotateCcw,
  Menu,
  X,
} from "lucide-react";

const items = [
  { href: "/admin", label: "Overview", Icon: ShieldCheck },
  { href: "/admin/events", label: "Events", Icon: CalendarDays },
  { href: "/admin/bookings", label: "Bookings", Icon: TicketCheck },
  { href: "/admin/scanner", label: "Ticket scanner", Icon: QrCode },
  { href: "/admin/payments", label: "Payment review", Icon: CreditCard },
  { href: "/admin/refunds", label: "Refund requests", Icon: RotateCcw },
  { href: "/admin/payment-settings", label: "Payment settings", Icon: WalletCards },
  { href: "/admin/analytics", label: "Analytics", Icon: BarChart3 },
  { href: "/admin/audit", label: "Audit history", Icon: ClipboardList },
  { href: "/admin/support", label: "Customer service", Icon: CircleHelp },
  { href: "/admin/administrators", label: "Administrators", Icon: UserCog },
  { href: "/admin/settings", label: "Settings", Icon: Settings2 },
] as const;

export default function AdminNavigation({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const creatingEvent = pathname === "/admin/events/new";
  const isActive = (href: string) =>
    href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-white/95 backdrop-blur">
        <div className="mx-auto flex min-h-[64px] max-w-[1600px] items-center justify-between gap-2 px-3 py-2 sm:min-h-[68px] sm:gap-3 sm:px-6">
          <Link href="/admin" className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-[var(--deep)] text-[var(--gold)]">
              <ShieldCheck size={21} />
            </span>
            <span>
              <span className="block text-sm font-extrabold tracking-[.12em] text-[var(--deep)]">TIKÉT</span>
              <span className="hidden text-[11px] text-[var(--muted)] sm:block">Platform administration</span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="hidden rounded-lg border border-[var(--line)] px-3 py-2 text-sm font-semibold text-[var(--deep)] transition hover:bg-[#f5f7f3] lg:inline-flex"
            >
              View website
            </Link>
            <Link
              href="/admin/events/new"
              aria-current={creatingEvent ? "page" : undefined}
              className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold text-white transition sm:text-sm ${
                creatingEvent
                  ? "bg-[var(--deep)] shadow-inner ring-2 ring-[var(--gold)]"
                  : "bg-[var(--forest)] hover:bg-[var(--deep)]"
              }`}
            >
              Create event
            </Link>
            <button
              type="button"
              className="grid size-10 shrink-0 place-items-center rounded-lg border border-[var(--line)] bg-white text-[var(--deep)] md:hidden"
              aria-label={menuOpen ? "Close administration menu" : "Open administration menu"}
              aria-expanded={menuOpen}
              aria-controls="admin-mobile-menu"
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
      </header>
      {menuOpen && <div className="fixed inset-x-0 bottom-0 top-16 z-40 bg-[#10231f]/35 backdrop-blur-[2px] md:hidden">
        <button type="button" aria-label="Close administration menu" onClick={() => setMenuOpen(false)} className="absolute inset-0 size-full" />
        <nav id="admin-mobile-menu" aria-label="Administration" className="relative z-10 max-h-full overflow-y-auto border-b border-[var(--line)] bg-white p-3 shadow-xl">
          <p className="px-3 pb-2 pt-1 text-[10px] font-bold uppercase tracking-[.16em] text-[var(--muted)]">Workspace</p>
          <div className="grid grid-cols-2 gap-2">
            {items.map(({ href, label, Icon }) => {
              const active = isActive(href);
              return <Link key={href} href={href} aria-current={active ? "page" : undefined} onClick={() => setMenuOpen(false)} className={`admin-sidebar-link flex min-h-12 items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold ${active ? "bg-[#edf5ef] text-[var(--forest)]" : "text-[var(--muted)] hover:bg-[#f5f7f3] hover:text-[var(--deep)]"}`}>
                <Icon size={17} className="shrink-0" />{label}
              </Link>;
            })}
            <Link href="/" onClick={() => setMenuOpen(false)} className="col-span-2 flex min-h-12 items-center rounded-xl border border-[var(--line)] px-3 py-2.5 text-sm font-semibold text-[var(--deep)]">View website</Link>
          </div>
        </nav>
      </div>}
      <div className="mx-auto max-w-[1600px] md:flex">
        <nav
          aria-label="Administration"
          className="hidden border-b border-[var(--line)] bg-white px-3 py-3 md:sticky md:top-[68px] md:block md:h-[calc(100vh-68px)] md:w-60 md:shrink-0 md:overflow-y-auto md:border-b-0 md:border-r md:px-4 md:py-6"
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
                  className={`admin-sidebar-link flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-semibold transition md:w-full ${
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

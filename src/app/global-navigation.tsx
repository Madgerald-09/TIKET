"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Compass, HeartHandshake, Home, CircleHelp, TicketCheck } from "lucide-react";
import LanguageSelector from "./language-selector";
import { translate, type Locale } from "@/lib/i18n";

const items = [
  { href: "/", key: "home", Icon: Home },
  { href: "/events", key: "events", Icon: CalendarDays },
  { href: "/trips", key: "trips", Icon: Compass },
  { href: "/charity", key: "charity", Icon: HeartHandshake },
  { href: "/contact", key: "support", Icon: CircleHelp },
] as const;

export default function GlobalNavigation({ locale }: { locale: Locale }) {
  const pathname = usePathname();
  const isHome = pathname === "/";
  const isAdmin = pathname.startsWith("/admin");
  if (isAdmin) return null;

  const active = (href: string) => href === "/" ? isHome : pathname === href || pathname.startsWith(`${href}/`);

  return <>
    {!isHome && <header className="site-topbar sticky top-0 z-40">
      <div className="mx-auto flex min-h-[68px] max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" className="site-brand min-w-0" aria-label="TIKÉT home">
          <Image src="/church-logo.png" alt="" width={44} height={44} className="size-10 shrink-0 rounded-full sm:size-11" />
          <span className="min-w-0"><b>TIKÉT</b><small>{locale === "am" ? "የኢትዮጵያ ዝግጅቶች" : "Events across Ethiopia"}</small></span>
        </Link>
        <nav aria-label="Main navigation" className="hidden items-center gap-1 lg:flex">
          {items.slice(1).map(({ href, key, Icon }) => <Link key={href} href={href} aria-current={active(href) ? "page" : undefined} className={`site-nav-link ${active(href) ? "is-active" : ""}`}><Icon size={16}/>{translate(locale, key)}</Link>)}
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          <LanguageSelector locale={locale} compact />
          <Link href="/bookings" className="site-booking-link"><TicketCheck size={16}/><span className="hidden sm:inline">{locale === "am" ? "ቦታ ማስያዣዬ" : "Find my booking"}</span><span className="sm:hidden">{locale === "am" ? "ቦታ" : "Booking"}</span></Link>
        </div>
      </div>
    </header>}

    <nav aria-label="Main navigation" className="site-mobile-nav fixed inset-x-3 bottom-[max(10px,env(safe-area-inset-bottom))] z-50 mx-auto grid max-w-xl grid-cols-5 rounded-2xl p-1.5 text-white md:hidden">
      {items.map(({ href, key, Icon }) => <Link key={href} href={href} aria-current={active(href) ? "page" : undefined} className={`site-mobile-nav-link ${active(href) ? "is-active" : ""}`}><Icon size={19}/><span>{translate(locale, key)}</span></Link>)}
    </nav>
  </>;
}

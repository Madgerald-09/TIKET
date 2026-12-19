"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { translate, type Locale } from "@/lib/i18n";

export default function GlobalFooter({ locale }: { locale: Locale }) {
  const pathname = usePathname();
  if (pathname.startsWith("/admin")) return null;

  return <>
    {pathname !== "/" && <footer className="site-footer">
      <div className="mx-auto grid max-w-7xl gap-9 px-5 py-10 sm:grid-cols-2 sm:px-6 lg:grid-cols-[1.5fr_1fr_1fr] lg:py-12">
        <div>
          <Link href="/" className="site-brand site-brand-footer">
            <Image src="/church-logo.png" alt="" width={44} height={44} className="size-10 rounded-full" />
            <span><b>TIKÉT</b><small>{locale === "am" ? "በአንድነት ይሰብሰቡ" : "Gather with purpose"}</small></span>
          </Link>
          <p className="mt-4 max-w-sm text-sm leading-6 text-white/65">{locale === "am" ? "በኢትዮጵያ ያሉ ዝግጅቶችን ያግኙ፣ ይመዝገቡ እና በቀላሉ ይሰብሰቡ።" : "Discover meaningful events, reserve your place, and bring people together across Ethiopia."}</p>
        </div>
        <div><p className="site-footer-label">{locale === "am" ? "ያስሱ" : "Explore"}</p><div className="mt-3 grid gap-2.5"><Link href="/events">{translate(locale, "events")}</Link><Link href="/trips">{translate(locale, "trips")}</Link><Link href="/charity">{translate(locale, "charity")}</Link></div></div>
        <div><p className="site-footer-label">{locale === "am" ? "እገዛ" : "Your TIKÉT"}</p><div className="mt-3 grid gap-2.5"><Link href="/bookings">{locale === "am" ? "ቦታ ማስያዣ ይፈልጉ" : "Find my booking"}</Link><Link href="/help">{locale === "am" ? "እገዛ እና ድጋፍ" : "Help and support"}</Link><Link href="/contact">{locale === "am" ? "ያግኙን" : "Contact us"}</Link><Link href="/privacy">{locale === "am" ? "ግላዊነት" : "Privacy"}</Link><Link href="/terms">{locale === "am" ? "ውሎች" : "Terms"}</Link></div></div>
        <div className="border-t border-white/10 pt-4 text-xs text-white/45 sm:col-span-2 lg:col-span-3 lg:flex lg:justify-between lg:pt-5"><span>© {new Date().getFullYear()} TIKÉT</span><span>{locale === "am" ? "ቦታዎን በቀላሉ ያስይዙ" : "Your next experience starts here."}</span></div>
      </div>
    </footer>}
    <div aria-hidden="true" className="h-24 md:hidden" />
  </>;
}

"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  CalendarDays,
  ChevronRight,
  Compass,
  Info,
  Languages,
  LogIn,
  Mail,
  Menu,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";

export default function SiteNav({ isAmharic }: { isAmharic: boolean }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  const closeMenu = () => setOpen(false);
  const linkClass =
    "group flex min-h-14 items-center gap-3 rounded-xl border border-[#edf0eb] bg-white px-3.5 py-2.5 transition hover:border-[#cbd9cf] hover:bg-[#f5f8f4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--forest)]";
  const iconClass =
    "grid size-10 shrink-0 place-items-center rounded-xl bg-[#edf5ef] text-[var(--forest)]";

  return (
    <>
      <div className="ml-auto hidden items-center gap-3 sm:flex">
        <Link
          href="/login"
          className="rounded-lg border border-[#d8ded8] px-4 py-2.5 text-sm font-semibold text-[var(--deep)]"
        >
          Sign in
        </Link>
        <Link
          href="/register"
          className="rounded-lg bg-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-white"
        >
          Sign up
        </Link>
      </div>

      <button
        type="button"
        aria-label={open ? "Close menu" : "Open menu"}
        aria-controls={open ? "mobile-site-menu" : undefined}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="ml-auto grid size-11 place-items-center rounded-xl border border-[#d8ded8] bg-white text-[var(--deep)] shadow-sm transition hover:bg-[#f5f8f4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--forest)] sm:hidden"
      >
        {open ? <X size={20} /> : <Menu size={20} />}
      </button>

      {open && (
        <div className="fixed inset-x-0 bottom-0 top-[72px] z-30 overflow-y-auto bg-[#073d36]/35 p-3 backdrop-blur-[2px] sm:hidden">
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={closeMenu}
            className="absolute inset-0 size-full cursor-default"
          />
          <div
            id="mobile-site-menu"
            className="relative z-10 mx-auto max-w-md rounded-[24px] border border-white/80 bg-[#fbfaf7] p-4 shadow-[0_24px_70px_rgba(7,61,54,0.22)]"
          >
            <div className="flex items-center justify-between gap-3 px-1 pb-3">
              <div>
                <p className="text-[10px] font-bold tracking-[.18em] text-[var(--forest)]">
                  የደብረ ምጥማቅ ቅዱስ ፊልጶስ ካትድራል ክብረ ሃይማኖት ሰንበት ትምህርት ቤት
                </p>
                <h2 className="serif mt-1 text-xl text-[var(--deep)]">
                  {isAmharic ? "የሚቀጥለውን ጉባኤ ያግኙ" : "Where would you like to go?"}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close menu"
                onClick={closeMenu}
                className="grid size-10 shrink-0 place-items-center rounded-full border border-[#e3e8e1] bg-white text-[#59645e] transition hover:bg-[#f0f3ef] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--forest)]"
              >
                <X size={18} />
              </button>
            </div>

            <nav aria-label="Mobile navigation" className="grid gap-2">
              <a href="#events" onClick={closeMenu} className={linkClass}>
                <span className={iconClass}><CalendarDays size={19} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-[var(--deep)]">
                    {isAmharic ? "ክስተቶችን ያግኙ" : "Discover events"}
                  </span>
                  <span className="mt-0.5 block text-xs text-[var(--muted)]">
                    {isAmharic ? "ጉዞዎች፣ ማፈግፈጊያዎች እና ስብሰባዎች" : "Trips, retreats and gatherings"}
                  </span>
                </span>
                <ChevronRight size={17} className="shrink-0 text-[#9ba69e] transition group-hover:translate-x-0.5" />
              </a>

              <a href="#about" onClick={closeMenu} className={linkClass}>
                <span className={iconClass}><Info size={19} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-[var(--deep)]">
                    {isAmharic ? "ስለ እኛ" : "About TIKÉT"}
                  </span>
                  <span className="mt-0.5 block text-xs text-[var(--muted)]">
                    {isAmharic ? "ስለ መድረኩ የበለጠ ይወቁ" : "A simpler way to gather"}
                  </span>
                </span>
                <ChevronRight size={17} className="shrink-0 text-[#9ba69e] transition group-hover:translate-x-0.5" />
              </a>

              <Link href="/contact" onClick={closeMenu} className={linkClass}>
                <span className={iconClass}><Mail size={19} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-[var(--deep)]">
                    {isAmharic ? "አግኙን" : "Contact"}
                  </span>
                  <span className="mt-0.5 block text-xs text-[var(--muted)]">
                    {isAmharic ? "ለእርዳታ እና ጥያቄዎች" : "We’re here to help"}
                  </span>
                </span>
                <ChevronRight size={17} className="shrink-0 text-[#9ba69e] transition group-hover:translate-x-0.5" />
              </Link>

              <Link
                href={`/?lang=${isAmharic ? "en" : "am"}`}
                onClick={closeMenu}
                className={linkClass}
              >
                <span className={iconClass}><Languages size={19} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-[var(--deep)]">
                    {isAmharic ? "English" : "አማርኛ"}
                  </span>
                  <span className="mt-0.5 block text-xs text-[var(--muted)]">
                    {isAmharic ? "Change language" : "ቋንቋ ይቀይሩ"}
                  </span>
                </span>
                <ChevronRight size={17} className="shrink-0 text-[#9ba69e] transition group-hover:translate-x-0.5" />
              </Link>
            </nav>

            <div className="mt-3 grid grid-cols-[.8fr_1.2fr] gap-2">
              <Link
                href="/login"
                onClick={closeMenu}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[#d8ded8] bg-white px-3 text-sm font-semibold text-[var(--deep)] transition hover:bg-[#f5f8f4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--forest)]"
              >
                <LogIn size={17} />
                {isAmharic ? "ግባ" : "Sign in"}
              </Link>
              <Link
                href="/register"
                onClick={closeMenu}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[var(--gold)] px-3 text-sm font-bold text-[var(--deep)] shadow-sm transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--forest)]"
              >
                {isAmharic ? "ይመዝገቡ" : "Sign up"}
                <ArrowUpRight size={17} />
              </Link>
            </div>

            <div className="mt-4 flex items-center justify-center gap-2 text-[10px] font-medium tracking-wide text-[#87918a]">
              <Compass size={13} />
              {isAmharic ? "ከቤተሰብዎ ጋር በትርጉም ይሰብሰቡ" : "Find your next meaningful gathering"}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

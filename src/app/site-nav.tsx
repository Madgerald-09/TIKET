"use client";

import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useState } from "react";

export default function SiteNav() {
  const [open, setOpen] = useState(false);
  return <><div className="ml-auto hidden items-center gap-3 sm:flex"><Link href="/login" className="rounded-lg border border-[#d8ded8] px-4 py-2.5 text-sm font-semibold text-[var(--deep)]">Sign in</Link><Link href="/register" className="rounded-lg bg-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-white">Organize an event</Link></div><button aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen(!open)} className="ml-auto grid size-10 place-items-center rounded-lg border border-[#d8ded8] sm:hidden">{open ? <X size={20}/> : <Menu size={20}/>}</button>{open&&<div className="absolute left-0 right-0 top-[72px] border-b border-[#edf0eb] bg-white p-5 shadow-lg sm:hidden"><nav className="grid gap-4 text-sm"><a href="#events" onClick={() => setOpen(false)}>Discover events</a><a href="#about" onClick={() => setOpen(false)}>About</a><Link href="/contact">Contact</Link><Link href="/?lang=am">አማርኛ</Link><Link href="/login">Sign in</Link><Link href="/register" className="rounded-lg bg-[var(--forest)] px-4 py-2.5 text-center font-semibold text-white">Organize an event</Link></nav></div>}</>;
}

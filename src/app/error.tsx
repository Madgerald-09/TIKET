"use client";

import Link from "next/link";
import { RotateCw } from "lucide-react";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="flex min-h-[70vh] items-center justify-center px-5 py-12">
    <section className="w-full max-w-xl rounded-3xl border border-[var(--line)] bg-white p-7 text-center shadow-sm sm:p-10">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#fff4d7] text-[#806317]"><RotateCw size={24}/></span>
      <p className="mt-5 text-xs font-bold tracking-[.18em] text-[var(--forest)]">TIKÉT</p>
      <h1 className="serif mt-2 text-3xl text-[var(--deep)]">This page had a problem</h1>
      <p className="mt-3 text-sm leading-6 text-[var(--muted)]">Your information is safe. Try loading the page again, or return to events.</p>
      <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
        <button type="button" onClick={() => reset()} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--forest)] px-5 py-2.5 text-sm font-semibold text-white"><RotateCw size={16}/>Try again</button>
        <Link href="/events" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--line)] px-5 py-2.5 text-sm font-semibold text-[var(--deep)]">Browse events</Link>
      </div>
    </section>
  </main>;
}

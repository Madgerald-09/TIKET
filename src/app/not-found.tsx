import Link from "next/link";
import { CalendarDays, Compass } from "lucide-react";

export default function NotFound() {
  return <main className="flex min-h-[70vh] items-center justify-center px-5 py-12">
    <section className="w-full max-w-xl rounded-3xl border border-[var(--line)] bg-white p-7 text-center shadow-sm sm:p-10">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#edf5ef] text-[var(--forest)]"><Compass size={25}/></span>
      <p className="mt-5 text-xs font-bold tracking-[.18em] text-[var(--forest)]">TIKÉT</p>
      <h1 className="serif mt-2 text-3xl text-[var(--deep)]">This page isn’t available</h1>
      <p className="mt-3 text-sm leading-6 text-[var(--muted)]">The link may be old, or the page may have moved. Browse current events or return to the home page.</p>
      <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
        <Link href="/events" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--forest)] px-5 py-2.5 text-sm font-semibold text-white"><CalendarDays size={17}/>Browse events</Link>
        <Link href="/" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[var(--line)] px-5 py-2.5 text-sm font-semibold text-[var(--deep)]">Go to home</Link>
      </div>
    </section>
  </main>;
}

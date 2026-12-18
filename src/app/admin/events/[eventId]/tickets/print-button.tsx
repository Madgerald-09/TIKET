"use client";

export default function PrintButton() {
  return <button onClick={() => window.print()} className="rounded-xl bg-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-white print:hidden">Print tickets</button>;
}

import Link from "next/link";
import { Mail, MessageCircle } from "lucide-react";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function ContactPage() {
  const support = await prisma.platformSetting.findUnique({ where: { key: "supportEmail" }, select: { value: true } });
  const email = typeof support?.value === "string" ? support.value : "";
  return <main className="mx-auto min-h-screen max-w-3xl px-5 py-10"><Link href="/" className="text-sm font-semibold text-[var(--forest)]">← TIKÉT home</Link><header className="mt-8 rounded-2xl bg-[var(--deep)] p-7 text-white"><p className="text-xs font-bold tracking-[.18em] text-[var(--gold)]">HELP & SUPPORT</p><h1 className="serif mt-3 text-4xl">How can we help?</h1><p className="mt-4 max-w-2xl leading-7 text-[#d5e2dc]">For booking, ticket, or payment questions, contact TIKÉT support. Payment evidence is reviewed by a TIKÉT administrator, and uploading a receipt does not confirm a booking.</p></header><section className="mt-6 rounded-2xl border border-[var(--line)] bg-white p-6"><div className="flex items-start gap-4"><span className="grid size-11 place-items-center rounded-xl bg-[#edf5ef] text-[var(--forest)]"><MessageCircle/></span><div><h2 className="serif text-2xl text-[var(--deep)]">Booking help</h2><p className="mt-2 text-sm leading-6 text-[var(--muted)]">Include your booking reference when asking about a booking or payment review.</p>{email&&<a href={`mailto:${email}`} className="mt-4 inline-flex items-center gap-2 font-semibold text-[var(--forest)]"><Mail size={16}/>{email}</a>}</div></div></section><Link href="/help" className="mt-5 inline-block text-sm font-semibold text-[var(--forest)] underline">Visit Help & support</Link></main>;
}

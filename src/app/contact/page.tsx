import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function ContactPage() {
  const organizations = await prisma.organization.findMany({
    where: { status: "VERIFIED", OR: [{ email: { not: null } }, { phone: { not: null } }] },
    select: { name: true, slug: true, email: true, phone: true, address: true },
    orderBy: { name: "asc" },
    take: 100,
  });

  return <main className="mx-auto min-h-screen max-w-5xl px-5 py-10">
    <Link href="/" className="text-sm font-semibold text-[var(--forest)]">← TIKÉT home</Link>
    <header className="mt-8 rounded-2xl bg-[var(--deep)] p-8 text-white md:p-12">
      <p className="text-xs font-bold tracking-[.18em] text-[var(--gold)]">CONTACT</p>
      <h1 className="serif mt-3 text-4xl">Talk to the event organizers</h1>
      <p className="mt-4 max-w-2xl leading-7 text-[#d5e2dc]">For event details, travel arrangements, or payment questions, contact the verified organization hosting the event. Payment is completed outside TIKÉT and receipts are reviewed by that organization.</p>
    </header>
    <section className="mt-9">
      <h2 className="serif text-2xl text-[var(--deep)]">Verified organizations</h2>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {organizations.map((organization) => <article key={organization.slug} className="rounded-xl border border-[var(--line)] bg-white p-5">
          <Link href={`/organizations/${organization.slug}`} className="serif text-xl font-semibold text-[var(--deep)] hover:text-[var(--forest)]">{organization.name}</Link>
          <div className="mt-4 space-y-2 text-sm text-[#59645e]">
            {organization.address && <p className="flex items-center gap-2"><MapPin size={15}/>{organization.address}</p>}
            {organization.phone && <a className="flex items-center gap-2 hover:text-[var(--forest)]" href={`tel:${organization.phone}`}><Phone size={15}/>{organization.phone}</a>}
            {organization.email && <a className="flex items-center gap-2 hover:text-[var(--forest)]" href={`mailto:${organization.email}`}><Mail size={15}/>{organization.email}</a>}
          </div>
        </article>)}
        {!organizations.length && <p className="rounded-xl border border-dashed border-[#cfd8d0] bg-white p-6 text-sm text-[var(--muted)]">Organization contact details will appear here as verified organizers add them. For a specific event, open its page to find the organizer.</p>}
      </div>
    </section>
  </main>;
}

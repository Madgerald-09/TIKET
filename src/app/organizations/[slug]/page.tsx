import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function OrganizationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const organization = await prisma.organization.findUnique({
    where: { slug },
    select: { name: true, description: true, email: true, phone: true, website: true, address: true, status: true },
  });
  if (!organization || organization.status !== "VERIFIED") notFound();

  return <main className="mx-auto min-h-screen max-w-4xl px-5 py-10">
    <Link href="/events" className="text-sm font-semibold text-[var(--forest)]">← Browse events</Link>
    <section className="mt-8 rounded-2xl border border-[var(--line)] bg-white p-7 shadow-sm md:p-10">
      <p className="text-xs font-bold tracking-[.16em] text-[var(--forest)]">VERIFIED ORGANIZATION</p>
      <h1 className="serif mt-3 text-4xl text-[var(--deep)]">{organization.name}</h1>
      {organization.description && <p className="mt-5 whitespace-pre-wrap text-sm leading-7 text-[#59645e]">{organization.description}</p>}
      <div className="mt-7 grid gap-3 text-sm text-[#59645e] sm:grid-cols-2">
        {organization.email && <a className="break-all underline" href={`mailto:${organization.email}`}>{organization.email}</a>}
        {organization.phone && <a className="underline" href={`tel:${organization.phone}`}>{organization.phone}</a>}
        {organization.address && <p>{organization.address}</p>}
        {organization.website && <a className="break-all underline" href={organization.website} target="_blank" rel="noopener noreferrer">Visit organization website ↗</a>}
      </div>
      <Link href="/events" className="mt-8 inline-flex rounded-lg bg-[var(--forest)] px-5 py-3 text-sm font-semibold text-white">Explore available events</Link>
    </section>
  </main>;
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function OrganizationPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const organization = await prisma.organization.findFirst({
    where: { slug, status: "VERIFIED" },
    select: { name: true, description: true, logoKey: true, phone: true, email: true, address: true, events: { where: { status: "PUBLISHED", startsAt: { gte: new Date() } }, orderBy: { startsAt: "asc" }, select: { name: true, slug: true, startsAt: true, location: true } } },
  });
  if (!organization) notFound();
  return <main className="mx-auto min-h-screen max-w-5xl px-5 py-10"><Link href="/" className="text-sm font-semibold text-[var(--forest)]">← TIKÉT</Link><header className="mt-8 rounded-2xl bg-[var(--deep)] p-8 text-white"><p className="text-xs font-bold tracking-[.18em] text-[var(--gold)]">VERIFIED ORGANIZATION</p><h1 className="serif mt-3 text-4xl">{organization.name}</h1><p className="mt-4 max-w-2xl leading-7 text-[#d5e2dc]">{organization.description}</p><p className="mt-5 text-sm text-[#c8d9d1]">{[organization.address,organization.phone,organization.email].filter(Boolean).join(" · ")}</p></header><h2 className="serif mt-10 text-2xl text-[var(--deep)]">Upcoming events</h2><div className="mt-4 divide-y divide-[var(--line)] rounded-xl border border-[var(--line)] bg-white">{organization.events.map(event=><Link key={event.slug} href={`/events/${event.slug}`} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-[#fbfaf7]"><span><b className="text-[var(--deep)]">{event.name}</b><small className="mt-1 block text-[var(--muted)]">{event.location}</small></span><span className="text-sm text-[var(--forest)]">{event.startsAt.toLocaleDateString("en", { dateStyle: "medium" })} →</span></Link>)}{!organization.events.length&&<p className="p-5 text-sm text-[var(--muted)]">No upcoming public events.</p>}</div></main>;
}

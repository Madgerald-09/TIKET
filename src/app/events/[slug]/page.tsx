import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { CalendarDays, MapPin, Users } from "lucide-react";
import { prisma } from "@/lib/prisma";
import SaveActivityButton from "@/app/saved/save-activity-button";

export const dynamic = "force-dynamic";

export default async function EventDetailsPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await prisma.event.findFirst({
    where: { slug, status: "PUBLISHED", organization: { status: "VERIFIED" } },
    include: { organization: { select: { name: true, slug: true, description: true } }, category: { select: { name: true } }, ticketCategories: { where: { active: true }, orderBy: { price: "asc" } } },
  });
  if (!event) notFound();

  return <main className="mx-auto min-h-screen max-w-5xl px-5 py-8">
    <Link href="/" className="text-sm font-semibold text-[var(--forest)]">← TIKÉT events</Link>
    {event.posterKey && <div className="relative mt-5 h-56 overflow-hidden rounded-2xl bg-[#e8eee8] sm:h-80">
      <Image src={`/api/events/${encodeURIComponent(event.slug)}/assets/poster`} alt={`${event.name} poster`} fill unoptimized sizes="(max-width: 1024px) 100vw, 1024px" className="object-cover" />
    </div>}
    <section className="relative mt-5 overflow-hidden rounded-2xl bg-[var(--deep)] p-7 text-white md:p-12">
      <div className="absolute inset-0 opacity-20" style={{ backgroundImage: "radial-gradient(var(--gold) 1.4px,transparent 1.6px)", backgroundSize: "22px 22px" }}/>
      <div className="relative"><span className="rounded bg-[#ffffff17] px-3 py-1 text-xs uppercase tracking-wider">{event.category.name}</span>
        <h1 className="serif mt-6 max-w-3xl text-4xl leading-tight md:text-5xl">{event.name}</h1>
        <p className="mt-3 text-sm text-[#c8d9d1]">Hosted by <Link className="underline decoration-[var(--gold)] underline-offset-4" href={`/organizations/${event.organization.slug}`}>{event.organization.name}</Link></p>
        <div className="mt-7 flex flex-wrap gap-x-6 gap-y-3 text-sm text-[#e0e9e4]">
          <span className="flex items-center gap-2"><CalendarDays size={16}/>{event.startsAt.toLocaleString("en", { dateStyle: "long", timeStyle: "short" })}</span>
          <span className="flex items-center gap-2"><MapPin size={16}/>{event.location}</span>
          <span className="flex items-center gap-2"><Users size={16}/>{event.capacity.toLocaleString()} places</span>
        </div>
      </div>
    </section>
    <div className="grid gap-8 py-9 md:grid-cols-[1fr_330px]">
      <article><h2 className="serif text-2xl text-[var(--deep)]">About this event</h2>
        <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-[#59645e]">{event.description}</p>
        {(event.terms || event.termsFileKey) && <>
          <h3 className="serif mt-8 text-xl text-[var(--deep)]">Terms and conditions</h3>
          {event.terms && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#59645e]">{event.terms}</p>}
          {event.termsFileKey && <a href={`/api/events/${encodeURIComponent(event.slug)}/assets/terms`} className="mt-3 inline-block text-sm font-semibold text-[var(--forest)] underline" target="_blank" rel="noreferrer">Download terms PDF ↗</a>}
        </>}
      </article>
      <aside className="h-fit rounded-xl border border-[var(--line)] bg-white p-5 shadow-sm">
        <p className="text-xs font-bold tracking-[.15em] text-[var(--forest)]">TICKET OPTIONS</p>
        <div className="mt-3 divide-y divide-[#edf0eb]">{event.ticketCategories.map(category=><div key={category.id} className="flex items-center justify-between gap-3 py-3"><div><b className="text-sm text-[var(--deep)]">{category.name}</b>{category.description&&<p className="mt-1 text-xs text-[var(--muted)]">{category.description}</p>}</div><b className="whitespace-nowrap text-sm text-[var(--forest)]">{Number(category.price)===0?"Free":`ETB ${Number(category.price).toLocaleString()}`}</b></div>)}</div>
        <div className="mt-4 flex flex-wrap items-center gap-2"><Link href={`/events/${event.slug}/register`} className="min-w-[12rem] flex-1 rounded-lg bg-[var(--forest)] px-4 py-3 text-center font-semibold text-white">Register for event</Link><SaveActivityButton eventId={event.id}/></div>
        <p className="mt-3 text-center text-[11px] text-[var(--muted)]">Registration closes {event.registrationDeadline.toLocaleDateString("en", { dateStyle: "medium" })}</p>
      </aside>
    </div>
  </main>;
}

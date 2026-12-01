import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentSession } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import { decideEventApproval } from "@/app/dashboard/events/actions";

export const dynamic = "force-dynamic";

export default async function EventReviewPage({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const { notice } = await searchParams;
  const session = await getCurrentSession();
  if (!session || session.user.banned) redirect("/login");
  if (!session.user.emailVerified) redirect("/login?verify=1");
  if (session.user.systemRole !== "SUPER_ADMIN") redirect("/dashboard");

  const submissions = await prisma.eventApproval.findMany({
    where: { status: "PENDING" },
    include: { event: { include: { organization: { select: { name: true, slug: true, status: true } } } } },
    orderBy: { createdAt: "asc" },
  });

  return <main className="mx-auto min-h-screen max-w-6xl px-5 py-10">
    <header className="flex items-center justify-between">
      <Link href="/dashboard" className="font-bold text-[var(--deep)]">TIKÉT · Platform administration</Link>
      <Link href="/admin/organizations" className="text-sm text-[var(--forest)]">Organization review →</Link>
    </header>
    <p className="mt-12 text-xs font-bold tracking-[.18em] text-[var(--forest)]">EVENT GOVERNANCE</p>
    <h1 className="serif mt-2 text-4xl text-[var(--deep)]">Event approvals</h1>
    <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--muted)]">New events become approved after review; the organization administrator must then publish them. Changes to live events take effect after approval.</p>
    {notice === "reviewed" && <p role="status" className="mt-5 rounded-lg bg-[#e6f3e8] p-3 text-sm text-[#287044]">Review saved. The event status has been updated.</p>}
    {notice === "already-reviewed" && <p role="status" className="mt-5 rounded-lg bg-[#fff4d7] p-3 text-sm text-[#866314]">This submission was already reviewed or changed. The list has been refreshed.</p>}
    <div className="mt-8 space-y-4">
      {submissions.map(submission => {
        const data = submission.snapshot as {
          name: string;
          description: string;
          category: string;
          startsAt: string;
          location: string;
          capacity: number;
          terms?: string | null;
          posterKey?: string | null;
          termsFileKey?: string | null;
          termsFileName?: string | null;
          ticketCategories?: { name: string; description?: string | null; price: number; capacity: number }[];
        };
        const posterUrl = `/api/events/${encodeURIComponent(submission.event.slug)}/assets/poster?approvalId=${encodeURIComponent(submission.id)}`;
        const termsUrl = `/api/events/${encodeURIComponent(submission.event.slug)}/assets/terms?approvalId=${encodeURIComponent(submission.id)}`;
        return <article key={submission.id} className="rounded-xl border border-[var(--line)] bg-white p-5 md:p-6">
          <div className="flex flex-wrap justify-between gap-3">
            <div>
              <h2 className="serif text-2xl text-[var(--deep)]">{data.name}</h2>
              <p className="mt-1 text-sm text-[var(--muted)]">{submission.event.organization.name} · {data.category}</p>
            </div>
            <span className="h-fit rounded-full bg-[#fff4d7] px-3 py-1 text-[10px] font-bold text-[#866314]">PENDING REVIEW</span>
          </div>
          {data.posterKey && <div className="relative mt-4 h-48 max-w-2xl overflow-hidden rounded-lg bg-[#e8eee8]">
            <Image src={posterUrl} alt={`${data.name} poster`} fill unoptimized sizes="(max-width: 672px) 100vw, 672px" className="object-cover" />
          </div>}
          <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-[#59645e]">{data.description}</p>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
            <div><dt className="text-xs text-[var(--muted)]">Starts</dt><dd className="mt-1">{new Date(data.startsAt).toLocaleString()}</dd></div>
            <div><dt className="text-xs text-[var(--muted)]">Location</dt><dd className="mt-1">{data.location}</dd></div>
            <div><dt className="text-xs text-[var(--muted)]">Capacity</dt><dd className="mt-1">{data.capacity.toLocaleString()}</dd></div>
          </dl>
          {(data.terms || data.termsFileKey) && <section className="mt-4 rounded-lg bg-[#fbfaf7] p-3">
            <h3 className="text-sm font-semibold text-[var(--deep)]">Terms and conditions</h3>
            {data.terms && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[#59645e]">{data.terms}</p>}
            {data.termsFileKey && <a href={termsUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm font-semibold text-[var(--forest)] underline">View {data.termsFileName || "terms PDF"} ↗</a>}
          </section>}
          <div className="mt-4 space-y-2">
            <h3 className="text-sm font-semibold text-[var(--deep)]">Ticket types</h3>
            {(data.ticketCategories || []).map((ticket, index) => <div key={`${ticket.name}-${index}`} className="rounded-lg border border-[#edf0eb] px-3 py-2 text-sm">
              <p className="font-semibold text-[var(--deep)]">{ticket.name} · {ticket.price === 0 ? "Free" : `ETB ${ticket.price.toLocaleString()}`} · {ticket.capacity.toLocaleString()} places</p>
              {ticket.description && <p className="mt-1 text-xs leading-5 text-[var(--muted)]">{ticket.description}</p>}
            </div>)}
          </div>
          <div className="mt-5 grid gap-3 border-t border-[var(--line)] pt-4 sm:grid-cols-[1fr_auto_auto]">
            <form action={decideEventApproval} className="grid gap-2 sm:flex">
              <input type="hidden" name="approvalId" value={submission.id}/>
              <input type="hidden" name="decision" value="REJECTED"/>
              <input name="reason" required maxLength={1000} placeholder="Reason for rejection" className="min-w-0 flex-1 rounded-lg border border-[#dce2dc] px-3 py-2 text-sm"/>
              <button className="rounded-lg border border-[#e7c8c5] px-3 py-2 text-sm font-semibold text-[#a64239]">Reject</button>
            </form>
            <form action={decideEventApproval}>
              <input type="hidden" name="approvalId" value={submission.id}/>
              <input type="hidden" name="decision" value="APPROVED"/>
              <button className="w-full rounded-lg bg-[var(--forest)] px-4 py-2 text-sm font-semibold text-white sm:w-auto">Approve</button>
            </form>
          </div>
        </article>;
      })}
      {!submissions.length && <div className="rounded-xl border border-dashed border-[#cfd8d0] bg-white p-10 text-center text-sm text-[var(--muted)]">No event submissions are awaiting review.</div>}
    </div>
  </main>;
}

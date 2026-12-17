import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSystemAdministrator } from "@/lib/authorization";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";
import { prisma } from "@/lib/prisma";
import { decidePlatformRefund } from "./actions";

export const dynamic = "force-dynamic";

export default async function AdminRefundsPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  try { await requireSystemAdministrator(); } catch { redirect("/login"); }
  const { result } = await searchParams;
  const refunds = await prisma.refund.findMany({
    where: { organizationId: PLATFORM_ORGANIZATION_ID },
    include: { registration: { include: { event: { select: { name: true, currency: true } }, participants: { select: { fullName: true } } } }, payment: { select: { transactionReference: true } }, authorizer: { select: { name: true } }, history: { orderBy: { createdAt: "asc" }, include: { actor: { select: { name: true } } } } },
    orderBy: [{ status: "asc" }, { requestedAt: "asc" }], take: 200,
  });
  const messages: Record<string, string> = { saved: "Refund review saved and the attendee was notified.", failed: "The review could not be saved. Refresh and try again.", "note-required": "Add a note when requesting information or rejecting a request.", "reference-required": "Enter the verified external transfer reference to complete a refund." };
  return <main className="mx-auto min-h-screen max-w-6xl px-4 py-6 sm:px-6 md:px-8 md:py-9">
    <Link href="/admin" className="text-sm font-semibold text-[var(--forest)]">← Admin overview</Link>
    <header className="mt-6 rounded-3xl bg-[var(--deep)] p-5 text-white sm:p-7"><p className="text-xs font-bold tracking-[.18em] text-[var(--gold)]">CUSTOMER CARE</p><h1 className="serif mt-2 text-3xl sm:text-4xl">Refund requests</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-white/75">Review ticket refund requests, ask the attendee for more information, or record the decision. Transfers are completed outside TIKÉT.</p></header>
    {result && messages[result] && <p role="status" className="mt-4 rounded-xl bg-[#edf5ef] p-3 text-sm text-[var(--deep)]">{messages[result]}</p>}
    <section className="mt-5 space-y-4">{refunds.map(refund => {
      const active = refund.status === "PENDING" || refund.status === "MORE_INFO_REQUESTED";
      return <article key={refund.id} className="rounded-2xl border border-[var(--line)] bg-white p-4 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold text-[var(--forest)]">{refund.registration.event.name}</p><h2 className="serif mt-1 text-xl text-[var(--deep)]">{refund.registration.contactName}</h2><p className="mt-1 break-all font-mono text-xs text-[var(--muted)]">{refund.registration.reference}</p></div><span className="rounded-full bg-[#fff4d7] px-3 py-1.5 text-xs font-bold text-[#755913]">{refund.status.replaceAll("_", " ")}</span></div>
        <div className="mt-4 grid gap-3 rounded-xl bg-[#f7f8f5] p-3 text-sm sm:grid-cols-2"><p><span className="text-xs text-[var(--muted)]">Amount requested</span><b className="mt-1 block">{refund.registration.event.currency} {Number(refund.amount).toLocaleString()}</b></p><p><span className="text-xs text-[var(--muted)]">Contact</span><b className="mt-1 block">{refund.registration.contactPhone}</b></p><p><span className="text-xs text-[var(--muted)]">Original transaction</span><b className="mt-1 block break-all">{refund.payment?.transactionReference || "Not provided"}</b></p><p><span className="text-xs text-[var(--muted)]">Ticket holders</span><b className="mt-1 block">{refund.registration.participants.map(person => person.fullName).join(", ")}</b></p></div>
        <p className="mt-4 whitespace-pre-wrap text-sm leading-6">{refund.reason}</p>
        {refund.decisionNote && <p className="mt-3 rounded-xl border border-[#ead9a6] bg-[#fffbef] p-3 text-sm leading-6"><b>Latest review note:</b> {refund.decisionNote}</p>}
        {refund.history.length > 0 && <details className="mt-4 text-sm"><summary className="cursor-pointer font-semibold text-[var(--forest)]">Review history ({refund.history.length})</summary><ol className="mt-3 space-y-2 border-l border-[var(--line)] pl-4 text-xs text-[var(--muted)]">{refund.history.map(item => <li key={item.id}>{item.createdAt.toLocaleString()} · {item.actor?.name || "Attendee"} · {item.toStatus.replaceAll("_", " ")}{item.note ? ` — ${item.note}` : ""}</li>)}</ol></details>}
        {active && <form action={decidePlatformRefund} className="mt-5 grid gap-2 border-t border-[var(--line)] pt-4 sm:grid-cols-2"><input type="hidden" name="refundId" value={refund.id}/><label className="text-xs font-semibold text-[var(--muted)] sm:col-span-2">Review note <textarea name="note" maxLength={1000} rows={2} placeholder="Required for an information request or rejection" className="mt-1 w-full rounded-xl border border-[var(--line)] px-3 py-2 text-sm font-normal"/></label><button name="decision" value="MORE_INFO_REQUESTED" className="min-h-11 rounded-xl border border-[var(--line)] px-3 py-2 text-sm font-semibold text-[var(--deep)]">Request more information</button><button name="decision" value="REJECTED" className="min-h-11 rounded-xl border border-[#e7c8c5] px-3 py-2 text-sm font-semibold text-[#a64239]">Reject request</button><button name="decision" value="APPROVED" className="min-h-11 rounded-xl bg-[var(--forest)] px-3 py-2 text-sm font-semibold text-white sm:col-span-2">Approve refund request</button></form>}
        {refund.status === "APPROVED" && <form action={decidePlatformRefund} className="mt-5 grid gap-2 border-t border-[var(--line)] pt-4 sm:grid-cols-[1fr_auto]"><input type="hidden" name="refundId" value={refund.id}/><input type="hidden" name="decision" value="COMPLETED"/><label className="text-xs font-semibold text-[var(--muted)]">Verified transfer reference<input name="externalReference" required maxLength={200} className="mt-1 min-h-11 w-full rounded-xl border border-[var(--line)] px-3 text-sm font-normal"/></label><button className="self-end rounded-xl bg-[var(--deep)] px-4 py-3 text-sm font-semibold text-white">Record completed transfer</button></form>}
      </article>;
    })}{refunds.length === 0 && <div className="rounded-2xl border border-dashed border-[var(--line)] bg-white p-10 text-center text-sm text-[var(--muted)]">No refund requests yet.</div>}</section>
  </main>;
}

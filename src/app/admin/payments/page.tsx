import Link from "next/link";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { requireSystemAdministrator } from "@/lib/authorization";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";
import { prisma } from "@/lib/prisma";
import { getPrivateDownloadUrl } from "@/lib/storage";
import { decidePayment } from "@/app/dashboard/organizations/[slug]/payments/actions";

export const dynamic = "force-dynamic";
type Destination = { provider?: string; name?: string; accountHolder?: string | null; accountNumber?: string | null; currency?: string };
function destination(value: Prisma.JsonValue | null): Destination {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Destination : {};
}

export default async function AdminPaymentQueue() {
  try { await requireSystemAdministrator(); } catch { redirect("/login"); }
  const payments = await prisma.payment.findMany({
    where: { organizationId: PLATFORM_ORGANIZATION_ID, status: "PENDING" },
    include: { registration: { include: { event: { select: { name: true, currency: true } }, user: { select: { name: true, email: true } }, participants: { select: { fullName: true } } } }, paymentMethod: { select: { name: true } }, proofs: { select: { id: true, objectKey: true, originalName: true, sizeBytes: true } } },
    orderBy: { submittedAt: "asc" },
  });
  const records = await Promise.all(payments.map(async payment => ({
    payment,
    destination: destination(payment.destinationSnapshot),
    proofs: await Promise.all(payment.proofs.map(async proof => ({ ...proof, url: await getPrivateDownloadUrl(proof.objectKey, proof.originalName) }))),
  })));
  return <main className="mx-auto min-h-screen max-w-6xl px-5 py-8"><Link href="/admin" className="text-sm font-semibold text-[var(--forest)]">← Admin overview</Link><p className="mt-8 text-xs font-bold tracking-[.16em] text-[var(--forest)]">MANUAL PAYMENT REVIEW</p><h1 className="serif mt-2 text-4xl text-[var(--deep)]">Payment verification</h1><p className="mt-2 text-sm text-[var(--muted)]">Compare transfer details with the event’s receiving account. An uploaded receipt is not confirmation by itself.</p><div className="mt-7 space-y-4">{records.map(({ payment, proofs, destination: recipient }) => <article key={payment.id} className="rounded-2xl border border-[var(--line)] bg-white p-5 md:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="serif text-2xl text-[var(--deep)]">{payment.registration.event.name}</h2><p className="mt-1 text-sm text-[var(--muted)]">Booking {payment.registration.reference}</p></div><span className="rounded-full bg-[#fff4d7] px-3 py-1 text-xs font-bold text-[#866314]">AWAITING REVIEW</span></div><dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3"><Detail label="Account holder" value={payment.registration.user?.name || payment.registration.contactName}/><Detail label="Email" value={payment.registration.user?.email || payment.registration.contactEmail || "Not available"}/><Detail label="Booking phone" value={payment.registration.contactPhone}/><Detail label="Amount submitted / due" value={`${recipient.currency || payment.registration.event.currency} ${Number(payment.amount).toLocaleString()} / ${Number(payment.registration.expectedAmount).toLocaleString()}`}/><Detail label="Receiving account" value={`${recipient.provider || recipient.name || payment.paymentMethod.name}${recipient.accountHolder ? ` · ${recipient.accountHolder}` : ""}${recipient.accountNumber ? ` · ${recipient.accountNumber}` : ""}`}/><Detail label="Transaction reference" value={payment.transactionReference || "Not provided"}/><Detail label="Submitted" value={payment.submittedAt.toLocaleString("am-ET")}/><Detail label="Payer" value={payment.payerName}/><Detail label="Participants" value={payment.registration.participants.map(person => person.fullName).join(", ")}/></dl><div className="mt-4 flex flex-wrap gap-2">{proofs.map(proof => <a key={proof.id} href={proof.url} target="_blank" rel="noreferrer" className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-semibold text-[var(--forest)]">Privately view {proof.originalName} · {Math.ceil(proof.sizeBytes / 1024)} KB ↗</a>)}</div><form action={decidePayment} className="mt-5 grid gap-3 border-t border-[var(--line)] pt-4 md:grid-cols-[1fr_auto_auto_auto]"><input type="hidden" name="paymentId" value={payment.id}/><textarea name="note" maxLength={1000} rows={2} placeholder="Required rejection reason, or note for more information" className="min-w-0 rounded-lg border border-[#dce2dc] px-3 py-2 text-sm"/><button name="decision" value="MORE_INFO_REQUESTED" className="rounded-lg border border-[var(--line)] px-3 py-2 text-sm font-semibold text-[var(--deep)]">Request information</button><button name="decision" value="REJECTED" className="rounded-lg border border-[#e7c8c5] px-3 py-2 text-sm font-semibold text-[#a64239]">Reject</button><button name="decision" value="APPROVED" className="rounded-lg bg-[var(--forest)] px-3 py-2 text-sm font-semibold text-white">Approve and issue tickets</button></form></article>)}{!records.length && <p className="rounded-2xl border border-dashed border-[var(--line)] bg-white p-10 text-center text-sm text-[var(--muted)]">No payments are waiting for review.</p>}</div></main>;
}
function Detail({ label, value }: { label: string; value: string }) { return <div><dt className="text-xs text-[var(--muted)]">{label}</dt><dd className="mt-1 break-words font-medium text-[var(--deep)]">{value}</dd></div>; }

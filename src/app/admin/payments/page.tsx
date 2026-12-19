import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import { Check, Clock3, FileSearch, Info, Search, ShieldCheck, TriangleAlert } from "lucide-react";
import { Prisma } from "@/generated/prisma/client";
import { requireSystemAdministrator } from "@/lib/authorization";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";
import { prisma } from "@/lib/prisma";
import { getPrivateDownloadUrl } from "@/lib/storage";
import PaymentDecisionForm from "./payment-decision-form";

export const dynamic = "force-dynamic";

type Destination = { provider?: string; name?: string; accountHolder?: string | null; accountNumber?: string | null; currency?: string };
type Filter = "pending" | "needs-info" | "history";

function destination(value: Prisma.JsonValue | null): Destination {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Destination : {};
}

export default async function AdminPaymentQueue({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; result?: string; delivery?: string }> }) {
  try { await requireSystemAdministrator(); } catch { redirect("/admin/login"); }
  const params = await searchParams;
  const filter: Filter = params.status === "needs-info" || params.status === "history" ? params.status : "pending";
  const query = params.q?.trim().slice(0, 100) || "";
  const searchWhere: Prisma.PaymentWhereInput = query ? {
    OR: [
      { payerName: { contains: query, mode: "insensitive" } },
      { transactionReference: { contains: query, mode: "insensitive" } },
      { registration: { reference: { contains: query, mode: "insensitive" } } },
      { registration: { event: { name: { contains: query, mode: "insensitive" } } } },
    ],
  } : {};
  const filterWhere: Prisma.PaymentWhereInput = filter === "pending"
    ? { status: "PENDING" }
    : filter === "needs-info"
      ? { status: "MORE_INFO_REQUESTED" }
      : { status: { in: ["APPROVED", "REJECTED"] } };

  const [pendingCount, needsInfoCount, approvedCount, rejectedCount, payments] = await Promise.all([
    prisma.payment.count({ where: { organizationId: PLATFORM_ORGANIZATION_ID, status: "PENDING" } }),
    prisma.payment.count({ where: { organizationId: PLATFORM_ORGANIZATION_ID, status: "MORE_INFO_REQUESTED" } }),
    prisma.payment.count({ where: { organizationId: PLATFORM_ORGANIZATION_ID, status: "APPROVED" } }),
    prisma.payment.count({ where: { organizationId: PLATFORM_ORGANIZATION_ID, status: "REJECTED" } }),
    prisma.payment.findMany({
      where: { organizationId: PLATFORM_ORGANIZATION_ID, ...filterWhere, ...searchWhere },
      include: {
        registration: { include: { event: { select: { name: true, currency: true } }, user: { select: { name: true, email: true } }, participants: { select: { fullName: true, ticketCategory: { select: { name: true } } } } } },
        paymentMethod: { select: { name: true } },
        proofs: { select: { id: true, objectKey: true, originalName: true, sizeBytes: true } },
        verifier: { select: { name: true } },
        clarifications: { orderBy: { createdAt: "asc" }, include: { user: { select: { name: true } } } },
      },
      orderBy: filter === "history" ? { reviewedAt: "desc" } : { submittedAt: "asc" },
      take: 50,
    }),
  ]);

  const records = await Promise.all(payments.map(async payment => ({
    payment,
    destination: destination(payment.destinationSnapshot),
    proofs: await Promise.all(payment.proofs.map(async proof => ({ ...proof, url: await getPrivateDownloadUrl(proof.objectKey) }))),
    clarifications: await Promise.all(payment.clarifications.map(async reply => ({ ...reply, url: reply.objectKey ? await getPrivateDownloadUrl(reply.objectKey) : null }))),
  })));
  const resultMessages: Record<string, { tone: "success" | "warning" | "error"; text: string }> = {
    approved: { tone: "success", text: "Payment approved. Tickets have been issued and the attendee has been notified." },
    rejected: { tone: "success", text: "Payment rejected and the attendee has been notified." },
    "more-info": { tone: "success", text: "Information requested. The attendee can now submit updated payment proof." },
    "already-reviewed": { tone: "warning", text: "This payment was already reviewed. Its current status is shown in Needs information or Review history." },
    "amount-mismatch": { tone: "error", text: "This payment amount does not match the booking total. No changes were made." },
    "note-required": { tone: "error", text: "Add a note before requesting more information or rejecting a payment." },
    concurrent: { tone: "warning", text: "Another review was saved at the same time. Refresh the page to see the latest status." },
    failed: { tone: "error", text: "The review could not be saved. No approval was recorded; please refresh and try again." },
    "not-found": { tone: "error", text: "That payment is no longer available to review." },
  };
  const baseNotice = params.result ? resultMessages[params.result] : undefined;
  const notice = params.result === "approved" && params.delivery
    ? { tone: params.delivery === "unavailable" ? "warning" as const : "success" as const, text: params.delivery === "email-sent" ? "Payment verified and approved. Tickets are issued and the ticket link was emailed." : params.delivery === "manual" ? "Payment verified and approved. Print or open the ticket and send it using the attendee’s selected delivery channel and contact." : params.delivery === "physical" ? "Payment verified and approved. Print the ticket for the attendee to collect at the event." : "Payment verified and approved. Tickets are issued, but email delivery failed. Use the event ticket page to print tickets and contact the attendee using the booking details." }
    : baseNotice;
  const filters: { id: Filter; label: string; count: number }[] = [
    { id: "pending", label: "Awaiting review", count: pendingCount },
    { id: "needs-info", label: "Needs information", count: needsInfoCount },
    { id: "history", label: "Review history", count: approvedCount + rejectedCount },
  ];

  return (
    <main className="mx-auto min-h-screen max-w-7xl px-4 py-6 sm:px-6 md:px-8 md:py-9">
      <Link href="/admin" className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--forest)] hover:underline">← Admin overview</Link>

      <header className="mt-6 overflow-hidden rounded-[28px] bg-[var(--deep)] p-6 text-white shadow-sm md:flex md:items-end md:justify-between md:p-8">
        <div className="max-w-2xl">
          <p className="inline-flex items-center gap-2 text-xs font-bold tracking-[.17em] text-[var(--gold)]"><ShieldCheck size={15}/> FINANCE WORKSPACE</p>
          <h1 className="serif mt-3 text-3xl md:text-5xl">Payment review</h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-[#d2ded7]">Match each payment to the event account records. Approving confirms the payment, updates the booking and issues tickets.</p>
        </div>
        <div className="mt-5 rounded-2xl border border-white/15 bg-white/5 p-4 md:mt-0 md:min-w-48">
          <p className="text-xs text-[#d2ded7]">Waiting for your review</p>
          <p className="mt-1 text-3xl font-semibold">{pendingCount.toLocaleString()}</p>
          <p className="mt-1 text-xs text-[#d2ded7]">{needsInfoCount} awaiting updated proof</p>
        </div>
      </header>

      <section aria-label="Payment summary" className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric icon={<Clock3 size={17}/>} label="Awaiting review" value={pendingCount} tone="gold"/>
        <Metric icon={<Info size={17}/>} label="Needs information" value={needsInfoCount} tone="blue"/>
        <Metric icon={<Check size={17}/>} label="Approved" value={approvedCount} tone="green"/>
        <Metric icon={<TriangleAlert size={17}/>} label="Rejected" value={rejectedCount} tone="rose"/>
      </section>

      {notice && <div role="status" className={`mt-5 rounded-2xl border px-4 py-3 text-sm font-medium ${notice.tone === "success" ? "border-[#b8d5c3] bg-[#eff8f1] text-[#176342]" : notice.tone === "warning" ? "border-[#e6d59f] bg-[#fff9e9] text-[#745b1a]" : "border-[#e7c8c5] bg-[#fff5f4] text-[#963c35]"}`}>{notice.text}</div>}

      {needsInfoCount > 0 && filter !== "needs-info" && <Link href="/admin/payments?status=needs-info" className="mt-5 flex items-start gap-3 rounded-2xl border border-[#e9d8a6] bg-[#fffbef] p-4 text-sm text-[#72591a] transition hover:border-[#d1b866]">
        <Info size={19} className="mt-0.5 shrink-0"/><span><b>{needsInfoCount} payment{needsInfoCount === 1 ? "" : "s"} need updated information.</b> They have left the review queue and are waiting for the attendee to submit new proof. <span className="font-semibold underline">View follow-up items →</span></span>
      </Link>}

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <nav aria-label="Payment status" className="flex w-full gap-2 overflow-x-auto pb-1 sm:w-auto">
          {filters.map(item => <Link key={item.id} href={`/admin/payments?status=${item.id}${query ? `&q=${encodeURIComponent(query)}` : ""}`} aria-current={filter === item.id ? "page" : undefined} className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${filter === item.id ? "bg-[var(--deep)] text-white" : "border border-[var(--line)] bg-white text-[var(--deep)] hover:bg-[#f4f7f3]"}`}>
            {item.label}<span className={`rounded-full px-2 py-0.5 text-xs ${filter === item.id ? "bg-white/15 text-white" : "bg-[#f1f3ef] text-[var(--muted)]"}`}>{item.count}</span>
          </Link>)}
        </nav>
        <form action="/admin/payments" className="flex w-full gap-2 sm:max-w-sm">
          {filter !== "pending" && <input type="hidden" name="status" value={filter}/>}
          <label className="relative min-w-0 flex-1"><span className="sr-only">Search payments</span><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"/><input name="q" defaultValue={query} placeholder="Search booking, payer, event…" className="h-11 w-full rounded-xl border border-[var(--line)] bg-white pl-9 pr-3 text-sm outline-none focus:border-[var(--forest)]"/></label>
          <button className="rounded-xl bg-[var(--forest)] px-4 text-sm font-semibold text-white hover:bg-[var(--deep)]">Search</button>
        </form>
      </div>

      <div className="mt-4 space-y-4">
        {records.map(({ payment, proofs, clarifications, destination: recipient }) => {
          const needsInfo = payment.status === "MORE_INFO_REQUESTED";
          const reviewed = payment.status === "APPROVED" || payment.status === "REJECTED";
          const latestReply = clarifications.at(-1);
          const hasReply = Boolean(latestReply && payment.reviewedAt && latestReply.createdAt > payment.reviewedAt);
          const currency = recipient.currency || payment.registration.event.currency;
          const statusClass = payment.status === "APPROVED" ? "bg-[#eaf5ed] text-[#176342]" : payment.status === "REJECTED" ? "bg-[#fff0ee] text-[#963c35]" : needsInfo ? "bg-[#fff7df] text-[#7a5f16]" : "bg-[#fff7df] text-[#7a5f16]";
          return <article key={payment.id} className="overflow-hidden rounded-3xl border border-[var(--line)] bg-white shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--line)] bg-[#fbfcfa] px-5 py-4 md:px-6">
              <div className="min-w-0"><p className="text-xs font-semibold tracking-wide text-[var(--forest)]">{payment.registration.event.name}</p><h2 className="serif mt-1 break-words text-2xl text-[var(--deep)]">{payment.registration.user?.name || payment.registration.contactName}</h2><p className="mt-1 font-mono text-xs text-[var(--muted)]">Booking {payment.registration.reference}</p></div>
              <span className={`rounded-full px-3 py-1.5 text-xs font-bold ${statusClass}`}>{payment.status.replaceAll("_", " ")}</span>
            </div>

            <div className="grid gap-5 p-5 md:grid-cols-[minmax(0,1fr)_minmax(240px,.7fr)] md:p-6">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-[.12em] text-[var(--muted)]">Payment details</h3>
                <dl className="mt-3 grid gap-x-5 gap-y-4 sm:grid-cols-2">
                  <Detail label="Amount submitted / due" value={`${currency} ${Number(payment.amount).toLocaleString()} / ${Number(payment.registration.expectedAmount).toLocaleString()}`} strong/>
                  <Detail label="Receiving account" value={`${recipient.provider || recipient.name || payment.paymentMethod.name}${recipient.accountHolder ? ` · ${recipient.accountHolder}` : ""}${recipient.accountNumber ? ` · ${recipient.accountNumber}` : ""}`}/>
                  <Detail label="Payer and phone" value={`${payment.payerName} · ${payment.phone}`}/>
                  <Detail label="Transaction reference" value={payment.transactionReference || "Not provided"}/>
                  <Detail label="Submitted" value={payment.submittedAt.toLocaleString("en", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Addis_Ababa" })}/>
                  <Detail label="Payment method" value={payment.paymentMethod.name}/>
                  <div className="sm:col-span-2"><Detail label="Attendees and ticket types" value={payment.registration.participants.map(person => `${person.fullName} · ${person.ticketCategory.name}`).join(", ") || "No participants listed"}/></div>
                  {payment.registration.contactEmail && <Detail label="Contact email" value={payment.registration.contactEmail}/>}
                  <Detail label="Ticket delivery" value={`${deliveryLabel(payment.registration.ticketDelivery)}${payment.registration.ticketDeliveryContact ? ` · ${payment.registration.ticketDeliveryContact}` : payment.registration.ticketDelivery === "EMAIL" && payment.registration.contactEmail ? ` · ${payment.registration.contactEmail}` : ""}`}/>
                  {payment.verifier && <Detail label="Reviewed by" value={payment.verifier.name}/>}
                </dl>
                {needsInfo && payment.verificationNote && <p className="mt-4 rounded-xl border border-[#ead9a6] bg-[#fffbef] p-3 text-sm leading-5 text-[#72591a]"><b>Information requested:</b> {payment.verificationNote}</p>}
                {clarifications.length > 0 && <div className="mt-4 space-y-2"><h3 className="text-xs font-bold uppercase tracking-[.12em] text-[var(--muted)]">Attendee replies</h3>{clarifications.map(reply => <div key={reply.id} className="rounded-xl border border-[#d9e6ee] bg-[#f4f9fc] p-3"><p className="text-xs font-semibold text-[#365d7d]">{reply.user?.name || "Attendee"} · {reply.createdAt.toLocaleString("en", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Addis_Ababa" })}</p>{reply.message && <p className="mt-2 whitespace-pre-wrap text-sm leading-5 text-[var(--deep)]">{reply.message}</p>}{reply.url && <div className="mt-3 space-y-2">{reply.contentType?.startsWith("image/") && <a href={reply.url} target="_blank" rel="noreferrer" aria-label={`Open ${reply.originalName || "attendee image"}`} className="block w-fit max-w-full overflow-hidden rounded-lg border border-[#cbd8e0] bg-white"><Image src={reply.url} alt={reply.originalName || "Image attached by attendee"} width={640} height={480} unoptimized loading="lazy" className="h-auto max-h-80 w-auto max-w-full object-contain"/></a>}<a href={reply.url} target="_blank" rel="noreferrer" className="inline-flex rounded-lg border border-[#cbd8e0] bg-white px-3 py-2 text-xs font-semibold text-[#365d7d]">Open {reply.originalName || "attachment"} ↗</a></div>}</div>)}</div>}
              </div>

              <aside className="rounded-2xl border border-[var(--line)] bg-[#f8faf7] p-4">
                <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-bold text-[var(--deep)]">Payment proof</h3><span className="text-xs text-[var(--muted)]">{proofs.length} file{proofs.length === 1 ? "" : "s"}</span></div>
                <div className="mt-3 space-y-2">{proofs.map(proof => <a key={proof.id} href={proof.url} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-white p-3 text-sm transition hover:border-[#a9c1b0] hover:shadow-sm"><span className="flex min-w-0 items-center gap-2"><FileSearch size={17} className="shrink-0 text-[var(--forest)]"/><span className="min-w-0"><span className="block truncate font-semibold text-[var(--deep)]">{proof.originalName}</span><span className="text-xs text-[var(--muted)]">{Math.max(1, Math.ceil(proof.sizeBytes / 1024))} KB</span></span></span><span className="shrink-0 text-xs font-semibold text-[var(--forest)]">Open ↗</span></a>)}
                  {!proofs.length && <p className="rounded-xl border border-dashed border-[var(--line)] bg-white p-4 text-sm leading-5 text-[var(--muted)]">No receipt is attached. Verify this payment using the transaction reference and receiving account records.</p>}
                </div>
                <p className="mt-3 text-xs leading-5 text-[var(--muted)]">Check the receiving account record before approving. Approval issues a ticket for each attendee.</p>
              </aside>
            </div>

            {needsInfo && !hasReply
              ? <div className="border-t border-[#ead9a6] bg-[#fffbef] px-5 py-4 text-sm leading-5 text-[#72591a] md:px-6"><b>Waiting for the attendee.</b> Their reply or attachment will appear here when they send it.</div>
              : needsInfo
                ? <PaymentDecisionForm paymentId={payment.id} scope="platform"/>
              : reviewed
                ? <div className="border-t border-[var(--line)] px-5 py-3 text-xs text-[var(--muted)] md:px-6">Reviewed {payment.reviewedAt?.toLocaleString("en", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Addis_Ababa" }) || ""}{payment.verificationNote ? ` · ${payment.verificationNote}` : ""}</div>
                : <PaymentDecisionForm paymentId={payment.id} scope="platform"/>}
          </article>;
        })}

        {!records.length && <div className="rounded-3xl border border-dashed border-[#cfd8d0] bg-white px-6 py-14 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-[#edf5ef] text-[var(--forest)]"><ShieldCheck size={22}/></span>
          <h2 className="serif mt-4 text-2xl text-[var(--deep)]">{query ? "No matching payments" : filter === "pending" ? "You’re all caught up" : filter === "needs-info" ? "No payments need follow-up" : "No payment decisions yet"}</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[var(--muted)]">{query ? "Try another booking reference, payer name, transaction reference, or event name." : filter === "pending" && needsInfoCount ? `${needsInfoCount} payment${needsInfoCount === 1 ? " is" : "s are"} waiting for attendees to send updated proof. You can check them in Needs information.` : filter === "pending" ? "New payment submissions will appear here with their receipt and booking details." : "Payments in this view will appear here when their status changes."}</p>
          {filter === "pending" && needsInfoCount > 0 && <Link href="/admin/payments?status=needs-info" className="mt-5 inline-flex rounded-xl bg-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-white">View needs information</Link>}
        </div>}
      </div>
      {payments.length === 50 && <p className="mt-4 text-center text-xs text-[var(--muted)]">Showing the latest 50 records in this view. Use search to find a specific payment.</p>}
    </main>
  );
}

function Metric({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: number; tone: "gold" | "blue" | "green" | "rose" }) {
  const tones = { gold: "bg-[#fff6df] text-[#795d13]", blue: "bg-[#edf4fa] text-[#365d7d]", green: "bg-[#eaf5ed] text-[#176342]", rose: "bg-[#fff0ee] text-[#963c35]" };
  return <div className="rounded-2xl border border-[var(--line)] bg-white p-4 shadow-sm"><div className="flex items-center justify-between gap-2"><span className="text-xs font-medium text-[var(--muted)]">{label}</span><span className={`grid size-8 place-items-center rounded-lg ${tones[tone]}`}>{icon}</span></div><b className="mt-2 block text-2xl text-[var(--deep)]">{value.toLocaleString()}</b></div>;
}

function Detail({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return <div><dt className="text-xs text-[var(--muted)]">{label}</dt><dd className={`mt-1 break-words text-sm ${strong ? "font-bold text-[var(--deep)]" : "font-medium text-[#39453d]"}`}>{value}</dd></div>;
}

function deliveryLabel(value: string) {
  return ({ EMAIL: "Email", TELEGRAM: "Telegram", WHATSAPP: "WhatsApp", PHYSICAL: "Printed · collect at event", OTHER: "Other messaging app" } as Record<string, string>)[value] || value;
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, CircleAlert, Clock3, Info } from "lucide-react";
import { prisma, withDatabaseContext } from "@/lib/prisma";
import PaymentProofForm from "./payment-proof-form";
import PaymentClarificationForm from "./payment-clarification-form";
import CopyButton from "./copy-button";

export const dynamic = "force-dynamic";
type Destination = { name?: string; provider?: string; accountHolder?: string | null; accountNumber?: string | null; instructions?: string; externalUrl?: string | null; currency?: string };

export default async function PaymentInstructionsPage({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  const registration = await withDatabaseContext({ registrationReference: reference }, () => prisma.registration.findUnique({
    where: { reference },
    include: {
      event: { select: { name: true, startsAt: true, location: true, currency: true } },
      payments: { orderBy: { submittedAt: "desc" }, take: 10, select: { id: true, status: true, amount: true, submittedAt: true, reviewedAt: true, transactionReference: true, verificationNote: true, destinationSnapshot: true } },
      paymentMethod: true,
    },
  }));
  if (!registration || Number(registration.expectedAmount) <= 0) notFound();
  const latestPayment = registration.payments[0];
  const destination = (registration.paymentDestinationSnapshot ?? latestPayment?.destinationSnapshot ?? registration.paymentMethod) as Destination | null;
  const canSubmit = registration.status === "AWAITING_PAYMENT" || latestPayment?.status === "MORE_INFO_REQUESTED";
  const currency = destination?.currency || registration.event.currency;
  const approved = registration.status === "APPROVED" || latestPayment?.status === "APPROVED";
  const rejected = latestPayment?.status === "REJECTED";
  const pending = (registration.status === "PAYMENT_PENDING" && latestPayment?.status !== "MORE_INFO_REQUESTED") || latestPayment?.status === "PENDING";

  return <main className="payment-page min-h-screen px-4 py-6 sm:px-6 sm:py-10">
    <div className="mx-auto max-w-3xl">
      <Link href={`/registrations/${reference}`} className="text-sm font-semibold text-[var(--forest)]">← Booking status</Link>

      <section className="payment-panel mt-6">
        <p className="text-xs font-bold tracking-[.15em] text-[var(--forest)]">EVENT PAYMENT</p>
        <h1 className="serif mt-2 text-3xl text-[var(--deep)]">How to pay</h1>
        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">Choose your ticket type in the registration form, then transfer the exact total shown here in one payment.</p>

        <div className="payment-summary mt-5">
          <div className="min-w-0">
            <p className="font-semibold text-[var(--deep)]">{registration.event.name}</p>
            <p className="mt-1 text-xs text-[var(--muted)]">{registration.event.startsAt.toLocaleString("en", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Addis_Ababa" })} · {registration.event.location}</p>
            <p className="mt-1 break-all text-xs text-[var(--muted)]">Booking reference · {registration.reference}</p>
          </div>
          <div className="payment-amount mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-3">
            <span className="text-sm text-[var(--muted)]">Exact amount due</span>
            <b className="text-xl text-[var(--forest)]">{currency} {Number(registration.expectedAmount).toLocaleString()}</b>
          </div>
        </div>

        {approved && <div className="payment-state payment-state-success mt-5"><CheckCircle2 size={21}/><div><b>Payment approved</b><p>Your booking is confirmed. Open booking status to view your tickets.</p><Link href={`/registrations/${reference}`} className="mt-2 inline-block font-semibold underline">View booking and tickets →</Link></div></div>}
        {pending && <div className="payment-state payment-state-pending mt-5"><Clock3 size={21}/><div><b>Payment awaiting admin confirmation</b><p>Your receipt was submitted successfully. An administrator must verify the transfer before this becomes a confirmed booking or a ticket is issued. After approval, your ticket PDF will be emailed to {registration.contactEmail || "your email"}.</p><Link href={`/registrations/${reference}`} className="mt-2 inline-block font-semibold underline">View booking status →</Link></div></div>}
        {rejected && <div className="payment-state payment-state-error mt-5"><CircleAlert size={21}/><div><b>Payment was not approved</b><p>{latestPayment?.verificationNote || "Check the administrator’s note on your booking status for next steps."}</p><Link href={`/registrations/${reference}`} className="mt-2 inline-block font-semibold underline">View booking status →</Link></div></div>}

        <section className="mt-7">
          <h2 className="serif text-xl text-[var(--deep)]">Complete these steps</h2>
          <ol className="payment-steps mt-4">
            {[
              ["Pay the exact total.", "Transfer the amount shown above to the event account below."],
              ["Save your confirmation.", "Capture the amount, date, receiving account, and transaction number."],
              ["Upload your receipt.", "Add the transaction number and attach the screenshot in the form below."],
              ["Wait for admin approval.", `Your booking is not confirmed until an administrator verifies the transfer. After approval, ticket PDFs will be emailed to ${registration.contactEmail || "your email"}${registration.ticketDelivery === "PHYSICAL" ? " and you can collect your printed ticket at the event" : ""}.`],
            ].map(([title, body], index) => <li key={title}><span className="payment-step-number">{index + 1}</span><p><b>{title}</b> {body}</p></li>)}
          </ol>
        </section>

        {!destination ? <div role="alert" className="payment-state payment-state-pending mt-6"><CircleAlert size={20}/><p>Payment details are temporarily unavailable. Please contact TIKÉT support.</p></div> : <section className="mt-7">
          <h2 className="serif text-xl text-[var(--deep)]">Where to pay</h2>
          <div className="payment-method-card mt-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-[var(--forest)]">{destination.provider || destination.name || "Payment account"}</p>
              {destination.accountHolder && <p className="mt-1 font-semibold text-[var(--deep)]">{destination.accountHolder}</p>}
              {destination.accountNumber && <p className="mt-1 break-all font-mono text-lg tracking-wide text-[var(--deep)]">{destination.accountNumber}</p>}
              {destination.instructions && <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-[#59645e]">{destination.instructions}</p>}
            </div>
            {destination.accountNumber && <CopyButton value={destination.accountNumber}/>}
          </div>
          <p className="mt-3 text-sm leading-6 text-[#59645e]">Use your full name as the payment reason and include the transaction number when you submit your receipt.</p>
          <p className="mt-5 text-xs font-bold tracking-[.12em] text-[var(--muted)]">SELECTED PAYMENT METHOD</p>
          <span className="payment-method-chip mt-2">{destination.provider || destination.name || "Manual transfer"}</span>
          {destination.externalUrl && <a href={destination.externalUrl} target="_blank" rel="noreferrer" className="mt-3 block font-semibold text-[var(--forest)] underline">Open payment provider ↗</a>}
        </section>}

        <div className="payment-safety-note mt-6"><Info size={20} className="mt-0.5 shrink-0"/><p>Your receipt is checked manually against the event account. A screenshot alone does not confirm your booking. Never share your banking password or PIN.</p></div>
      </section>

      {latestPayment?.status === "MORE_INFO_REQUESTED" && <section className="payment-panel mt-6">
        <h2 className="serif text-2xl text-[var(--deep)]">The administrator needs more information</h2>
        <p className="mt-2 text-sm leading-6 text-[#604b19]">{latestPayment.verificationNote || "Please reply with the information requested by the administrator."}</p>
        <PaymentClarificationForm reference={reference} phone={registration.contactPhone}/>
      </section>}

      {canSubmit && latestPayment?.status !== "MORE_INFO_REQUESTED" && destination && registration.paymentMethodId && <section className="payment-panel mt-6">
        <h2 className="serif text-2xl text-[var(--deep)]">Submit payment</h2>
        <p className="mt-2 text-sm leading-6 text-[var(--muted)]">Enter the transfer details and upload the confirmation image or PDF. Your booking stays pending until an administrator approves it.</p>
        <PaymentProofForm reference={reference} methodId={registration.paymentMethodId} expectedAmount={Number(registration.expectedAmount)} registeredPhone={registration.contactPhone} currency={currency}/>
      </section>}

      {registration.payments.length > 0 && <section className="payment-panel mt-6">
        <h2 className="serif text-2xl text-[var(--deep)]">Payment history</h2>
        <div className="mt-4 divide-y divide-[var(--line)]">
          {registration.payments.map(payment => <article key={payment.id} className="payment-history-row">
            <div className="min-w-0"><p className="font-semibold text-[var(--deep)]">{payment.submittedAt.toLocaleString("en", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Addis_Ababa" })}</p><p className="mt-1 break-all text-xs text-[var(--muted)]">{payment.transactionReference || "No transaction number"}</p></div>
            <div className="shrink-0 text-right"><b className="text-sm text-[var(--deep)]">{currency} {Number(payment.amount).toLocaleString()}</b><span className={`payment-status-badge payment-status-${payment.status.toLowerCase()}`}>{payment.status.replaceAll("_", " ")}</span></div>
          </article>)}
        </div>
      </section>}
    </div>
  </main>;
}

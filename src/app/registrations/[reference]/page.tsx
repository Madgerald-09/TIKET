import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { withDatabaseContext, withRlsTransaction } from "@/lib/prisma";
import { createTicketToken } from "@/lib/tickets";
import QRCode from "qrcode";
import RefundRequestForm from "./refund-request-form";

export const dynamic = "force-dynamic";

export default async function RegistrationStatusPage({ params, searchParams }: { params: Promise<{ reference: string }>; searchParams: Promise<{ delivery?: string }> }) {
  const [{ reference }, { delivery }] = await Promise.all([params, searchParams]);
  const registration = await withDatabaseContext({ registrationReference: reference }, () => withRlsTransaction(tx => tx.registration.findUnique({
    where: { reference },
    include: {
      event: { select: { name: true, slug: true, startsAt: true, location: true, currency: true, paymentMode: true } },
      participants: { include: { ticketCategory: { select: { name: true } }, ticket: { select: { id: true, ticketCode: true, status: true, qrTokenDigest: true } } } },
      payments: { orderBy: { submittedAt: "desc" }, take: 1, select: { status: true, verificationNote: true } },
      refunds: { orderBy: { requestedAt: "desc" }, take: 1, select: { status: true, amount: true, reason: true, decisionNote: true, requestedAt: true } },
    },
  })));
  if (!registration) notFound();
  const paymentStatus = registration.payments[0]?.status;
  const refund = registration.refunds[0];
  const deliveryName = ({ EMAIL: "email", TELEGRAM: "Telegram", WHATSAPP: "WhatsApp", PHYSICAL: "physical collection at the event", OTHER: "your selected messaging app" } as Record<string, string>)[registration.ticketDelivery] || "your selected delivery method";
  const deliveryTarget = registration.ticketDeliveryContact || registration.contactEmail;
  const ticketEmailNotice = !registration.contactEmail
    ? "No delivery email was recorded for this booking. Download your tickets below and contact support if you need help."
    : delivery === "unavailable"
      ? `We could not send the ticket email to ${registration.contactEmail}. Your tickets are available to download below.`
      : delivery === "email-sent"
        ? `PDF tickets were emailed to ${registration.contactEmail}. You can also download each ticket below.`
        : `PDF tickets are sent to ${registration.contactEmail}. If you do not see the email, download each ticket below.`;

  return <main className="mx-auto min-h-screen max-w-5xl px-5 py-8"><Link href="/" className="text-sm font-semibold text-[var(--forest)]">TIKÉT</Link><div className="mt-7 rounded-xl border border-[var(--line)] bg-white p-6 md:p-8"><p className="text-xs font-bold tracking-[.16em] text-[var(--forest)]">BOOKING REFERENCE</p><h1 className="mt-2 text-xl font-bold tracking-wide text-[var(--deep)]">{registration.reference}</h1><h2 className="serif mt-6 text-3xl text-[var(--deep)]">{registration.event.name}</h2><p className="mt-2 text-sm text-[var(--muted)]">{registration.event.startsAt.toLocaleString("am-ET", { dateStyle: "long", timeStyle: "short" })} · {registration.event.location}</p><div className="mt-5 flex flex-wrap items-center gap-3"><StatusBadge status={paymentStatus || registration.status}/><span className="text-sm text-[var(--muted)]">{registration.participants.length} attendee{registration.participants.length===1?"":"s"} · {registration.event.currency} {Number(registration.expectedAmount).toLocaleString()}</span></div>
      {registration.status==="AWAITING_PAYMENT"&&<div className="mt-6 rounded-lg bg-[#f5f2e9] p-4"><b className="text-sm text-[var(--deep)]">Payment is required before your ticket is issued.</b><p className="mt-1 text-sm leading-6 text-[#5b6257]">Use the payment details configured for this event, then submit your receipt. Your place is reserved until {registration.reservationExpiresAt?.toLocaleTimeString("am-ET",{timeStyle:"short"})||"the reservation expires"}.</p><Link href={`/registrations/${registration.reference}/payment`} className="mt-3 inline-block rounded-lg bg-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-white">View payment instructions →</Link></div>}
      {paymentStatus==="MORE_INFO_REQUESTED"&&<div className="mt-6 rounded-2xl border border-[#ead9a6] bg-[#fffbef] p-4 text-sm leading-6 text-[#6c551b]"><b>The administrator needs more information:</b><p className="mt-1">{registration.payments[0]?.verificationNote||"Please reply with the details requested."}</p><Link className="mt-2 inline-block font-semibold underline" href={`/registrations/${registration.reference}/payment`}>Send a reply or attachment →</Link></div>}
      {registration.status==="PAYMENT_PENDING"&&paymentStatus!=="MORE_INFO_REQUESTED"&&<div className="mt-6 rounded-lg bg-[#fff4d7] p-4 text-sm leading-6 text-[#6c551b]"><b>Payment awaiting admin confirmation</b><p className="mt-1">Your receipt was submitted. An administrator must verify the transfer before this becomes a confirmed booking or a ticket is issued. After approval, PDF tickets will be emailed to {registration.contactEmail || "your email"}{registration.ticketDelivery !== "EMAIL" ? `; your additional preference is ${deliveryName}${deliveryTarget ? ` · ${deliveryTarget}` : ""}` : ""}.</p></div>}
      {registration.status==="REJECTED"&&<div className="mt-6 rounded-lg bg-[#fbe8e5] p-4 text-sm leading-6 text-[#a64239]"><b>Payment was rejected.</b><p className="mt-1">{registration.payments[0]?.verificationNote || "The administrator did not provide a reason. Contact TIKÉT support for next steps."}</p><Link href={`/registrations/${registration.reference}/payment`} className="mt-3 inline-block font-semibold underline">Review payment details →</Link></div>}
      {registration.status==="APPROVED"&&<><div className="mt-6 rounded-xl border border-[#d9e9dd] bg-[#f2f8f3] p-4 text-sm leading-6 text-[#28523a]"><b>Booking approved. Your tickets are ready.</b> {ticketEmailNotice}{registration.ticketDelivery === "PHYSICAL" ? " Collect your printed ticket at the event entrance using your booking reference and phone number as well." : registration.ticketDelivery !== "EMAIL" ? ` Your additional delivery preference is ${deliveryName}${deliveryTarget ? ` · ${deliveryTarget}` : ""}.` : ""}</div><div className="mt-7"><p className="text-xs font-bold tracking-[.16em] text-[var(--forest)]">YOUR DIGITAL TICKETS</p><h3 className="serif mt-2 text-2xl text-[var(--deep)]">Ready for event day</h3>{registration.participants.map(async participant=>{if(!participant.ticket)return null;const token=createTicketToken(participant.ticket.ticketCode);const qr=await QRCode.toDataURL(token,{width:256,margin:1,color:{dark:"#0b2e2b",light:"#ffffff"}});return <TicketCard key={participant.id} reference={registration.reference} name={participant.fullName} category={participant.ticketCategory.name} eventName={registration.event.name} date={registration.event.startsAt.toLocaleDateString("en",{dateStyle:"medium"})} location={registration.event.location} ticketCode={participant.ticket.ticketCode} status={participant.ticket.status} qr={qr} token={token}/>})}</div></>}
      {(refund || registration.status==="APPROVED"&&paymentStatus==="APPROVED")&&<section className="mt-7 rounded-2xl border border-[#e7dfc9] bg-[#fffdf7] p-4 sm:p-5"><p className="text-[10px] font-bold tracking-[.16em] text-[#806317]">BOOKING SUPPORT</p>{refund ? <><div className="mt-2 flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold text-[var(--deep)]">Refund request · {refund.status.replaceAll("_"," ")}</h3><span className="text-xs text-[var(--muted)]">{registration.event.currency} {Number(refund.amount).toLocaleString()}</span></div><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-[var(--muted)]">{refund.reason}</p>{refund.decisionNote&&<p className="mt-3 rounded-xl border border-[#ead9a6] bg-[#fffbef] p-3 text-sm leading-6"><b>Administrator response:</b> {refund.decisionNote}</p>}<p className="mt-3 text-xs text-[var(--muted)]">Refund transfers are completed outside TIKÉT after administrative review.</p>{refund.status==="MORE_INFO_REQUESTED"&&<RefundRequestForm reference={registration.reference} response/>}</> : <RefundRequestForm reference={registration.reference}/>}</section>}
      <div className="mt-7 border-t border-[var(--line)] pt-5"><h3 className="serif text-xl text-[var(--deep)]">Attendees</h3><div className="mt-2 divide-y divide-[var(--line)]">{registration.participants.map((participant,index)=><div key={participant.id} className="flex justify-between py-3 text-sm"><span>{index+1}. {participant.fullName}</span><span className="text-[var(--muted)]">{participant.ticketCategory.name}</span></div>)}</div></div>
    </div></main>;
}

function StatusBadge({status}:{status:string}) { const approved=["APPROVED","ISSUED"].includes(status);const rejected=["REJECTED","CANCELLED"].includes(status);return <span className={`rounded-full px-3 py-1.5 text-[10px] font-bold ${approved?"bg-[#e2f2e7] text-[#287044]":rejected?"bg-[#fbe8e5] text-[#a64239]":"bg-[#fff4d7] text-[#866314]"}`}>{status.replaceAll("_"," ")}</span> }

function TicketCard({reference,name,category,eventName,date,location,ticketCode,status,qr,token}:{reference:string;name:string;category:string;eventName:string;date:string;location:string;ticketCode:string;status:string;qr:string;token:string}) {
  return <div className="mt-4">
    <article className="ticket-card print:break-inside-avoid"><div className="ticket-left"><div><div className="serif ticket-attendee">{name}</div><p className="mt-1 text-xs uppercase tracking-[.18em] text-[#e8d89b]">{category}</p></div><div className="ticket-qr-frame"><Image src={qr} alt={`QR code for ${ticketCode}`} className="ticket-qr" width={128} height={128} unoptimized/></div></div><div className="ticket-main"><div className="ticket-brand"><span className="ticket-brand-mark">✥</span><div><span>TIKÉT</span><small>DIGITAL EVENT PASS</small></div></div><p className="ticket-event-name">{eventName}</p><div className="ticket-details"><span><b>DATE</b>{date}</span><span><b>LOCATION</b>{location}</span><span><b>TICKET ID</b>{ticketCode}</span></div><p className="ticket-status">{status.replaceAll("_"," ")}</p></div></article>
    <a href={`/api/tickets/${encodeURIComponent(ticketCode)}/pdf?token=${encodeURIComponent(token)}&reference=${encodeURIComponent(reference)}`} className="ticket-download print:hidden" download>Download ticket PDF <span aria-hidden="true">↓</span></a>
  </div>;
}

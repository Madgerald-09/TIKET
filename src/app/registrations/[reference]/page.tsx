import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { prisma, withDatabaseContext } from "@/lib/prisma";
import { createTicketToken } from "@/lib/tickets";
import QRCode from "qrcode";
import RefundRequestForm from "./refund-request-form";

export const dynamic = "force-dynamic";

export default async function RegistrationStatusPage({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  const registration = await withDatabaseContext({ registrationReference: reference }, () => prisma.registration.findUnique({
    where: { reference },
    include: {
      event: { select: { name: true, slug: true, startsAt: true, location: true, organization: { select: { name: true } } } },
      participants: { include: { ticketCategory: { select: { name: true } }, ticket: { select: { id: true, ticketCode: true, status: true, qrTokenDigest: true } } } },
      payments: { orderBy: { submittedAt: "desc" }, take: 1, select: { status: true } },
      refunds: { orderBy: { requestedAt: "desc" }, take: 1, select: { status: true, amount: true, reason: true, requestedAt: true } },
    },
  }));
  if (!registration) notFound();
  const paymentStatus = registration.payments[0]?.status;
  const refund = registration.refunds[0];

  return <main className="mx-auto min-h-screen max-w-5xl px-5 py-8"><Link href="/" className="text-sm font-semibold text-[var(--forest)]">TIKÉT</Link><div className="mt-7 rounded-xl border border-[var(--line)] bg-white p-6 md:p-8"><p className="text-xs font-bold tracking-[.16em] text-[var(--forest)]">REGISTRATION REFERENCE</p><h1 className="mt-2 text-xl font-bold tracking-wide text-[var(--deep)]">{registration.reference}</h1><h2 className="serif mt-6 text-3xl text-[var(--deep)]">{registration.event.name}</h2><p className="mt-2 text-sm text-[var(--muted)]">{registration.event.startsAt.toLocaleString("en", { dateStyle: "long", timeStyle: "short" })} · {registration.event.location}</p><div className="mt-5 flex flex-wrap items-center gap-3"><StatusBadge status={paymentStatus || registration.status}/><span className="text-sm text-[var(--muted)]">{registration.participants.length} attendee{registration.participants.length===1?"":"s"} · ETB {Number(registration.expectedAmount).toLocaleString()}</span></div>
      {registration.status==="AWAITING_PAYMENT"&&<div className="mt-6 rounded-lg bg-[#f5f2e9] p-4"><b className="text-sm text-[var(--deep)]">Payment is required before your ticket is issued.</b><p className="mt-1 text-sm leading-6 text-[#5b6257]">Choose an organization payment method, complete the transfer externally, then submit your receipt. Your place is reserved until {registration.reservationExpiresAt?.toLocaleTimeString("en",{timeStyle:"short"})||"the reservation expires"}.</p><Link href={`/registrations/${registration.reference}/payment`} className="mt-3 inline-block rounded-lg bg-[var(--forest)] px-4 py-2.5 text-sm font-semibold text-white">View payment instructions →</Link></div>}
      {paymentStatus==="MORE_INFO_REQUESTED"&&<div className="mt-6 rounded-lg bg-[#fff4d7] p-4 text-sm leading-6 text-[#6c551b]">The organizer requested another payment detail. <Link className="font-semibold underline" href={`/registrations/${registration.reference}/payment`}>Review payment instructions and resubmit proof</Link>.</div>}
      {registration.status==="PAYMENT_PENDING"&&paymentStatus!=="MORE_INFO_REQUESTED"&&<div className="mt-6 rounded-lg bg-[#fff4d7] p-4 text-sm leading-6 text-[#6c551b]">Payment proof submitted. The organizer will compare it with their account records. A screenshot alone does not confirm payment.</div>}
      {registration.status==="REJECTED"&&<div className="mt-6 rounded-lg bg-[#fbe8e5] p-4 text-sm text-[#a64239]">Payment was rejected. Contact {registration.event.organization.name} for next steps.</div>}
      {refund&&<div className="mt-6 rounded-lg bg-[#f5f2e9] p-4 text-sm leading-6"><b>Refund {refund.status.replaceAll("_"," ")}</b><p className="mt-1">ETB {Number(refund.amount).toLocaleString()} · Requested {refund.requestedAt.toLocaleDateString()}</p><p className="mt-1">{refund.reason}</p><p className="mt-2 text-xs text-[var(--muted)]">External payment refunds are completed by the organizer through their payment provider.</p></div>}
      {registration.status==="APPROVED"&&paymentStatus==="APPROVED"&&!refund&&<RefundRequestForm reference={registration.reference}/>}
      {registration.status==="APPROVED"&&<><div className="mt-7"><p className="text-xs font-bold tracking-[.16em] text-[var(--forest)]">YOUR DIGITAL TICKETS</p><h3 className="serif mt-2 text-2xl text-[var(--deep)]">Ready for event day</h3>{registration.participants.map(async participant=>{if(!participant.ticket)return null;const token=createTicketToken(participant.ticket.ticketCode);const qr=await QRCode.toDataURL(token,{width:256,margin:1,color:{dark:"#0b2e2b",light:"#ffffff"}});return <TicketCard key={participant.id} name={participant.fullName} category={participant.ticketCategory.name} eventName={registration.event.name} date={registration.event.startsAt.toLocaleDateString("en",{dateStyle:"medium"})} location={registration.event.location} ticketCode={participant.ticket.ticketCode} status={participant.ticket.status} qr={qr} token={token}/>})}</div></>}
      <div className="mt-7 border-t border-[var(--line)] pt-5"><h3 className="serif text-xl text-[var(--deep)]">Attendees</h3><div className="mt-2 divide-y divide-[var(--line)]">{registration.participants.map((participant,index)=><div key={participant.id} className="flex justify-between py-3 text-sm"><span>{index+1}. {participant.fullName}</span><span className="text-[var(--muted)]">{participant.ticketCategory.name}</span></div>)}</div></div>
    </div></main>;
}

function StatusBadge({status}:{status:string}) { const approved=["APPROVED","ISSUED"].includes(status);const rejected=["REJECTED","CANCELLED"].includes(status);return <span className={`rounded-full px-3 py-1.5 text-[10px] font-bold ${approved?"bg-[#e2f2e7] text-[#287044]":rejected?"bg-[#fbe8e5] text-[#a64239]":"bg-[#fff4d7] text-[#866314]"}`}>{status.replaceAll("_"," ")}</span> }

function TicketCard({name,category,eventName,date,location,ticketCode,status,qr,token}:{name:string;category:string;eventName:string;date:string;location:string;ticketCode:string;status:string;qr:string;token:string}) {
  return <article className="ticket-card mt-4 print:break-inside-avoid"><div className="ticket-left"><div><div className="serif text-2xl tracking-wide">{name}</div><p className="mt-1 text-[10px] uppercase tracking-[.15em] text-[#e8d89b]">{category}</p></div><Image src={qr} alt={`QR code for ${ticketCode}`} className="ticket-qr" width={128} height={128} unoptimized/><span className="text-[9px] tracking-wider">ID · {ticketCode}</span></div><div className="ticket-main"><div><div className="flex items-center gap-2 text-[var(--gold)]"><span className="grid size-11 place-items-center rounded-full border border-[var(--gold)] font-serif text-2xl">✥</span><span className="font-serif text-lg leading-tight">{eventName}</span></div><p className="mt-4 text-[9px] font-semibold uppercase tracking-wider text-[#dfd9c3]">{status.replaceAll("_"," ")}</p></div><div className="flex flex-col gap-2 text-[10px] uppercase tracking-wide text-[#dfd9c3]"><span>DATE: {date}</span><span>LOCATION: {location}</span></div></div><div className="ticket-stub"><span className="ticket-stub-word">TIKÉT</span><span className="ticket-stub-meta">{date} · {location}</span><a href={`/api/tickets/${encodeURIComponent(ticketCode)}/pdf?token=${encodeURIComponent(token)}`} className="rounded bg-[#f4c542] px-2 py-1 text-[9px] font-bold text-[#073d36] print:hidden">PDF</a></div></article>;
}

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import { requireSystemAdministrator } from "@/lib/authorization";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";
import { prisma } from "@/lib/prisma";
import { createTicketToken } from "@/lib/tickets";
import PrintButton from "./print-button";

export const dynamic = "force-dynamic";

export default async function PrintPaidEventTicketsPage({ params }: { params: Promise<{ eventId: string }> }) {
  try { await requireSystemAdministrator(); } catch { redirect("/admin/login"); }
  const { eventId } = await params;
  const event = await prisma.event.findFirst({ where: { id: eventId, organizationId: PLATFORM_ORGANIZATION_ID }, select: { id: true, name: true, startsAt: true, location: true, currency: true } });
  if (!event) notFound();
  const tickets = await prisma.ticket.findMany({
    where: { eventId, status: "ISSUED", registration: { status: "APPROVED", payments: { some: { status: "APPROVED" } } } },
    include: { participant: { select: { fullName: true, phone: true, email: true, ticketCategory: { select: { name: true, price: true } }, registration: { select: { contactName: true, contactPhone: true, contactEmail: true, ticketDelivery: true, ticketDeliveryContact: true } } } } },
    orderBy: [{ participant: { fullName: "asc" } }, { ticketCode: "asc" }],
  });
  const records = await Promise.all(tickets.map(async ticket => {
    const token = createTicketToken(ticket.ticketCode);
    const qr = await QRCode.toDataURL(token, { width: 220, margin: 1, color: { dark: "#073d36", light: "#ffffff" } });
    return { ...ticket, qr };
  }));

  return <main className="mx-auto min-h-screen max-w-5xl px-4 py-6 sm:px-6 print:max-w-none print:p-0">
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden"><div><Link href="/admin/events" className="text-sm font-semibold text-[var(--forest)]">← Events</Link><h1 className="serif mt-2 text-3xl text-[var(--deep)]">Paid attendee tickets</h1><p className="mt-1 text-sm text-[var(--muted)]">{event.name} · {records.length} ticket{records.length === 1 ? "" : "s"}. Contact details are included for sending tickets to attendees.</p></div><PrintButton/></div>
    <div className="grid gap-4 sm:grid-cols-2 print:block">
      {records.map(ticket => {
        const p = ticket.participant;
        const phone = p.phone || p.registration.contactPhone;
        const email = p.email || p.registration.contactEmail;
        const deliveryContact = p.registration.ticketDeliveryContact;
        const telegramName = p.registration.ticketDelivery === "TELEGRAM" && deliveryContact && !/^\+?[0-9\s()-]+$/.test(deliveryContact) ? deliveryContact.replace(/^@/, "") : null;
        const whatsappNumber = p.registration.ticketDelivery === "WHATSAPP" && deliveryContact ? deliveryContact.replace(/\D/g, "") : null;
        const ticketPdf = `/api/tickets/${encodeURIComponent(ticket.ticketCode)}/pdf?token=${encodeURIComponent(createTicketToken(ticket.ticketCode))}`;
        return <article key={ticket.id} className="break-inside-avoid rounded-2xl border-2 border-[#073d36] bg-white p-4 shadow-sm print:mb-4 print:shadow-none">
          <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-[10px] font-bold tracking-[.16em] text-[#176b45]">TIKÉT · PAID TICKET</p><h2 className="serif mt-1 text-xl text-[#073d36]">{event.name}</h2><p className="mt-1 text-sm font-semibold">{p.fullName}</p><p className="text-xs text-[#59645e]">{p.ticketCategory.name} · {event.startsAt.toLocaleString("en", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Addis_Ababa" })}</p></div><img src={ticket.qr} alt={`Ticket QR code for ${p.fullName}`} width="92" height="92" className="size-[92px] shrink-0"/></div>
          <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 border-t border-[#dce4dc] pt-2 text-xs"><p><b>Phone:</b> {phone}</p><p><b>Email:</b> {email || "—"}</p><p><b>Booking contact:</b> {p.registration.contactName}</p><p><b>Delivery:</b> {p.registration.ticketDelivery === "PHYSICAL" ? "Printed · collect at event" : p.registration.ticketDelivery}</p>{p.registration.ticketDeliveryContact&&<p className="col-span-2"><b>Send to:</b> {p.registration.ticketDeliveryContact}</p>}<p><b>Ticket code:</b> <span className="font-mono">{ticket.ticketCode}</span></p><p><b>Location:</b> {event.location}</p><p><b>Paid:</b> {event.currency} {Number(p.ticketCategory.price).toLocaleString()}</p></div>
          <div className="mt-3 flex flex-wrap gap-2 print:hidden"><a href={ticketPdf} className="rounded-lg bg-[#073d36] px-3 py-2 text-xs font-semibold text-white">Download ticket PDF</a>{telegramName&&<a href={`https://t.me/${encodeURIComponent(telegramName)}`} target="_blank" rel="noreferrer" className="rounded-lg border border-[#dce4dc] px-3 py-2 text-xs font-semibold text-[#073d36]">Open Telegram chat</a>}{whatsappNumber&&<a href={`https://wa.me/${whatsappNumber}`} target="_blank" rel="noreferrer" className="rounded-lg border border-[#dce4dc] px-3 py-2 text-xs font-semibold text-[#073d36]">Open WhatsApp</a>}</div>
        </article>;
      })}
    </div>
    {!records.length && <p className="rounded-xl border border-dashed border-[#cbd9cf] p-8 text-center text-sm text-[#59645e]">There are no paid, approved tickets to print yet.</p>}
    <style>{`@media print { @page { margin: 12mm; } body { background: white !important; } }`}</style>
  </main>;
}

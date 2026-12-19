import Link from "next/link";
import { redirect } from "next/navigation";
import { resendApprovedTicketEmail } from "./actions";
import { requireSystemAdministrator } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";

export const dynamic = "force-dynamic";

export default async function AdminBookingsPage({ searchParams }: { searchParams: Promise<{ user?: string; delivery?: string }> }) {
  try { await requireSystemAdministrator(); } catch { redirect("/admin/login"); }
  const { user, delivery } = await searchParams;
  const rows = await prisma.registration.findMany({
    where: { organizationId: PLATFORM_ORGANIZATION_ID, status: { in: ["APPROVED", "REFUNDED"] }, ...(user ? { userId: user } : {}) },
    include: {
      user: { select: { id: true, name: true, email: true } },
      event: { select: { name: true, slug: true, currency: true } },
      payments: { orderBy: { submittedAt: "desc" }, take: 1, select: { id: true, status: true, amount: true } },
      participants: { select: { id: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  return <main className="mx-auto min-h-screen max-w-6xl px-5 py-8">
    <Link href="/admin" className="text-sm font-semibold text-[var(--forest)]">← Admin overview</Link>
    <p className="mt-8 text-xs font-bold tracking-[.16em] text-[var(--forest)]">PLATFORM OPERATIONS</p>
    <h1 className="serif mt-2 text-4xl text-[var(--deep)]">Confirmed bookings</h1>
    <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--muted)]">Only admin-approved paid registrations and confirmed free bookings appear here. Paid registrations stay out of bookings until an administrator verifies the submitted receipt. Review submitted receipts in <Link href="/admin/payments" className="font-semibold text-[var(--forest)] underline">Payment review</Link>; after approval the booking and tickets are created.</p>
    {delivery && <p role="status" className={`mt-5 rounded-xl border p-4 text-sm font-medium ${delivery === "sent" ? "border-[#b8d5c3] bg-[#eff8f1] text-[#176342]" : "border-[#e6d59f] bg-[#fff9e9] text-[#745b1a]"}`}>{delivery === "sent" ? "Ticket email sent to the booking contact." : "The email could not be sent. Check the email provider configuration and try again; tickets remain available from the booking page."}</p>}
    {user && <Link href="/admin/bookings" className="mt-3 inline-block text-sm font-semibold text-[var(--forest)]">Clear user filter</Link>}
    <div className="mt-6 overflow-x-auto rounded-2xl border border-[var(--line)] bg-white">
      <table className="w-full min-w-[1050px] text-left text-sm">
        <thead className="bg-[#f5f7f3] text-xs text-[var(--muted)]"><tr>{["Booking and attendee", "Event", "Created", "Booking", "Payment review", "Ticket delivery"].map(label => <th key={label} className="px-4 py-3">{label}</th>)}</tr></thead>
        <tbody>{rows.map(row => {
          const payment = row.payments[0];
          return <tr key={row.id} className="border-t border-[var(--line)] align-top">
            <td className="px-4 py-3"><Link className="font-mono text-xs font-semibold text-[var(--forest)]" href={`/registrations/${row.reference}`}>{row.reference}</Link><b className="mt-1 block">{row.contactName}</b><span className="block text-xs text-[var(--muted)]">{row.contactPhone} · {row.contactEmail || "No email supplied"}</span><span className="block text-xs text-[var(--muted)]">{row.participants.length} attendee{row.participants.length === 1 ? "" : "s"}</span></td>
            <td className="px-4 py-3">{row.event.name}</td>
            <td className="px-4 py-3">{row.createdAt.toLocaleDateString("en", { timeZone: "Africa/Addis_Ababa" })}</td>
            <td className="px-4 py-3">{row.status.replaceAll("_", " ")}</td>
            <td className="px-4 py-3">{payment ? <><b>{payment.status.replaceAll("_", " ")}</b><span className="block text-xs text-[var(--muted)]">{row.event.currency} {Number(payment.amount).toLocaleString()}</span>{payment.status === "PENDING" && <Link className="mt-1 inline-block text-xs font-semibold text-[var(--forest)] underline" href={`/admin/payments?q=${encodeURIComponent(row.reference)}`}>Open receipt review →</Link>}</> : <span className="text-xs text-[var(--muted)]">No receipt submitted yet</span>}</td>
            <td className="px-4 py-3">{row.ticketDelivery === "PHYSICAL" ? "Printed · collect at event" : row.ticketDelivery === "EMAIL" ? `Email · ${row.contactEmail || "not supplied"}` : `${row.ticketDelivery}${row.ticketDeliveryContact ? ` · ${row.ticketDeliveryContact}` : ""}`}{row.status === "APPROVED" && row.contactEmail && <form action={resendApprovedTicketEmail} className="mt-2"><input type="hidden" name="registrationId" value={row.id}/><button className="rounded-lg border border-[var(--forest)] px-3 py-1.5 text-xs font-semibold text-[var(--forest)] hover:bg-[#edf5ef]">Resend ticket email</button></form>}</td>
          </tr>;
        })}</tbody>
      </table>
      {!rows.length && <p className="p-8 text-center text-sm text-[var(--muted)]">No confirmed bookings yet. Receipts awaiting a decision are in Payment review.</p>}
    </div>
  </main>;
}

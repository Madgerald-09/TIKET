import { NextResponse } from "next/server";
import { AuthorizationError, requireOrganizationRole } from "@/lib/authorization";
import { toCsv } from "@/lib/csv";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const headers: Record<string, string[]> = {
  registrations: ["Reference", "Event", "Name", "Phone", "Email", "Status", "Amount", "Created at", "Participant", "Ticket type"],
  payments: ["Registration", "Event", "Payer", "Phone", "Amount", "Currency", "Status", "Transaction reference", "Submitted at", "Reviewed at"],
  attendance: ["Ticket code", "Event", "Attendee", "Ticket type", "Checked in at", "Staff user"],
  refunds: ["Registration", "Event", "Amount", "Status", "Reason", "External reference", "Requested at", "Completed at"],
};

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const type = new URL(request.url).searchParams.get("type") || "";
  if (!Object.hasOwn(headers, type)) return NextResponse.json({ error: "Choose a valid report type." }, { status: 400 });

  try {
    const organization = await prisma.organization.findUnique({ where: { slug }, select: { id: true, slug: true } });
    if (!organization) return NextResponse.json({ error: "Organization not found." }, { status: 404 });
    await requireOrganizationRole(organization.id, ["CHURCH_ADMIN", "PAYMENT_VERIFIER"]);

    let rows: unknown[][];
    if (type === "registrations") {
      const entries = await prisma.registration.findMany({ where: { organizationId: organization.id }, orderBy: { createdAt: "desc" }, include: { event: { select: { name: true } }, participants: { include: { ticketCategory: { select: { name: true } } } } } });
      rows = entries.flatMap(item => item.participants.length ? item.participants.map(person => [item.reference, item.event.name, item.contactName, item.contactPhone, item.contactEmail, item.status, item.expectedAmount, item.createdAt, person.fullName, person.ticketCategory.name]) : [[item.reference, item.event.name, item.contactName, item.contactPhone, item.contactEmail, item.status, item.expectedAmount, item.createdAt, "", ""]]);
    } else if (type === "payments") {
      const entries = await prisma.payment.findMany({ where: { organizationId: organization.id }, orderBy: { submittedAt: "desc" }, include: { registration: { include: { event: { select: { name: true, currency: true } } } } } });
      rows = entries.map(item => [item.registration.reference, item.registration.event.name, item.payerName, item.phone, item.amount, item.registration.event.currency, item.status, item.transactionReference, item.submittedAt, item.reviewedAt]);
    } else if (type === "attendance") {
      const entries = await prisma.qRCheckIn.findMany({ where: { organizationId: organization.id }, orderBy: { checkedInAt: "desc" }, include: { ticket: { include: { participant: true, ticketCategory: true } }, event: { select: { name: true } } } });
      rows = entries.map(item => [item.ticket.ticketCode, item.event.name, item.ticket.participant.fullName, item.ticket.ticketCategory.name, item.checkedInAt, item.staffUserId]);
    } else {
      const entries = await prisma.refund.findMany({ where: { organizationId: organization.id }, orderBy: { requestedAt: "desc" }, include: { registration: { include: { event: { select: { name: true } } } } } });
      rows = entries.map(item => [item.registration.reference, item.registration.event.name, item.amount, item.status, item.reason, item.externalReference, item.requestedAt, item.completedAt]);
    }

    const csv = toCsv([headers[type]!, ...rows]);
    return new Response(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${organization.slug.replaceAll(/[^a-zA-Z0-9_-]/g, "_")}-${type}.csv"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: 403 });
    console.error("Organization report export failed", error);
    return NextResponse.json({ error: "The report could not be generated." }, { status: 500 });
  }
}

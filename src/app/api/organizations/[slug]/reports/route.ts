import { requireOrganizationRole } from "@/lib/authorization";
import { toCsv } from "@/lib/csv";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

function csvResponse(rows: unknown[][], name: string) {
  return new Response(toCsv(rows), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.csv"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const organization = await prisma.organization.findUnique({ where: { slug }, select: { id: true } });
  if (!organization) return new Response("Not found", { status: 404 });
  try { await requireOrganizationRole(organization.id, ["CHURCH_ADMIN", "PAYMENT_VERIFIER"]); } catch { return new Response("Forbidden", { status: 403 }); }
  const type = new URL(request.url).searchParams.get("type");
  if (type === "registrations") {
    const records = await prisma.registration.findMany({ where: { organizationId: organization.id }, include: { event: { select: { name: true } }, participants: { include: { ticketCategory: { select: { name: true } }, ticket: { select: { ticketCode: true, status: true } } } } }, orderBy: { createdAt: "desc" }, take: 10000 });
    return csvResponse([["Registration", "Event", "Created", "Contact", "Phone", "Status", "Expected ETB", "Participant", "Category", "Ticket ID", "Ticket status"], ...records.flatMap(registration => registration.participants.map(participant => [registration.reference, registration.event.name, registration.createdAt, registration.contactName, registration.contactPhone, registration.status, registration.expectedAmount, participant.fullName, participant.ticketCategory.name, participant.ticket?.ticketCode, participant.ticket?.status]))], `tiket-${slug}-registrations`);
  }
  if (type === "payments") {
    const payments = await prisma.payment.findMany({ where: { organizationId: organization.id }, include: { registration: { select: { reference: true, event: { select: { name: true } } } }, paymentMethod: { select: { name: true } }, verifier: { select: { name: true } } }, orderBy: { submittedAt: "desc" }, take: 10000 });
    return csvResponse([["Registration", "Event", "Submitted", "Payment method", "Transaction reference", "Submitted ETB", "Verified ETB", "Status", "Reviewed by", "Reviewed at"], ...payments.map(payment => [payment.registration.reference, payment.registration.event.name, payment.submittedAt, payment.paymentMethod.name, payment.transactionReference, payment.amount, payment.status === "APPROVED" ? payment.amount : "", payment.status, payment.verifier?.name, payment.reviewedAt])], `tiket-${slug}-payments`);
  }
  if (type === "attendance") {
    const records = await prisma.qRCheckIn.findMany({ where: { organizationId: organization.id }, include: { event: { select: { name: true } }, ticket: { include: { participant: { select: { fullName: true } } } }, staff: { select: { name: true } } }, orderBy: { checkedInAt: "desc" }, take: 10000 });
    return csvResponse([["Event", "Ticket ID", "Participant", "Checked in", "Staff", "Offline"], ...records.map(record => [record.event.name, record.ticket.ticketCode, record.ticket.participant.fullName, record.checkedInAt, record.staff.name, record.offline])], `tiket-${slug}-attendance`);
  }
  if (type === "refunds") {
    const records = await prisma.refund.findMany({ where: { organizationId: organization.id }, include: { registration: { select: { reference: true, event: { select: { name: true } } } }, authorizer: { select: { name: true } } }, orderBy: { requestedAt: "desc" }, take: 10000 });
    return csvResponse([["Registration", "Event", "Requested", "Amount ETB", "Status", "Reason", "Authorized by", "External refund reference", "Completed"], ...records.map(refund => [refund.registration.reference, refund.registration.event.name, refund.requestedAt, refund.amount, refund.status, refund.reason, refund.authorizer?.name, refund.externalReference, refund.completedAt])], `tiket-${slug}-refunds`);
  }
  return new Response("Choose registrations, payments, attendance, or refunds.", { status: 400 });
}

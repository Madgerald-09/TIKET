import { getTicketForToken } from "@/lib/tickets";
import { createTicketPdf } from "@/lib/ticket-pdf";

export const runtime = "nodejs";

export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const query = new URL(request.url).searchParams;
  const token = query.get("token") || "";
  const reference = query.get("reference") || "";
  if (!token.startsWith(`${code}.`) || !/^TK-\d{4}-[A-F0-9]{24}$/.test(reference)) return new Response("Invalid ticket token", { status: 404 });
  const ticket = await getTicketForToken(token, reference);
  if (!ticket || ticket.ticketCode !== code || ticket.status === "CANCELLED" || ticket.status === "REFUNDED") return new Response("Ticket not found", { status: 404 });

  const bytes = await createTicketPdf({
    ticketCode: ticket.ticketCode,
    status: ticket.status,
    participantName: ticket.participant.fullName,
    ticketCategoryName: ticket.ticketCategory.name,
    eventName: ticket.event.name,
    eventDate: ticket.event.startsAt,
    location: ticket.event.location,
  }, token);
  const body = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(body).set(bytes);
  return new Response(body, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${code}.pdf"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}

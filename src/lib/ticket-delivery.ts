import "server-only";
import nodemailer from "nodemailer";
import { createTicketPdf, type TicketPdfData } from "@/lib/ticket-pdf";
import { sendWithResend } from "@/lib/resend-email";

export type TicketDeliveryInput = {
  email: string | null;
  reference: string;
  eventName: string;
  eventDate: Date;
  delivery: string;
  tickets: Array<TicketPdfData & { token: string }>;
};

export async function sendTicketDeliveryNotice(input: TicketDeliveryInput): Promise<"email-sent" | "unavailable"> {
  if (!input.email || !input.tickets.length) return "unavailable";
  const baseUrl = process.env.BETTER_AUTH_URL;
  if (!baseUrl) return "unavailable";
  const link = `${baseUrl.replace(/\/$/, "")}/registrations/${encodeURIComponent(input.reference)}?delivery=email-sent`;
  const preferences: Record<string, string> = { EMAIL: "email only", TELEGRAM: "Telegram", WHATSAPP: "WhatsApp", PHYSICAL: "printed collection at the event", OTHER: "other messaging app" };
  const additionalPreference = input.delivery === "EMAIL" ? "" : `\n\nAdditional delivery preference: ${preferences[input.delivery] || "other"}.`;
  const subject = `Your TIKÉT tickets for ${input.eventName}`;
  const message = `Your booking is approved and your tickets are ready. PDF tickets for each attendee are attached. You can also open this secure booking link to view and download them: ${link}\n\nBooking reference: ${input.reference}\nEvent: ${input.eventName}\nEvent date: ${input.eventDate.toLocaleString("en", { dateStyle: "long", timeStyle: "short", timeZone: "Africa/Addis_Ababa" })}${additionalPreference}`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#17352d"><h1>Your tickets are ready</h1><p>Your booking for <b>${escapeHtml(input.eventName)}</b> is approved. Your digital ticket PDF${input.tickets.length === 1 ? " is" : "s are"} attached to this email.</p><p><a href="${escapeHtml(link)}" style="display:inline-block;background:#176b45;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none">View and download tickets</a></p><p>Booking reference: <b>${escapeHtml(input.reference)}</b></p><p>Keep this link private. It gives access to your booking and tickets.</p></div>`;
  try {
    const attachments = await Promise.all(input.tickets.map(async ticket => ({
      filename: `${ticket.ticketCode}.pdf`,
      content: Buffer.from(await createTicketPdf(ticket, ticket.token)),
      contentType: "application/pdf",
    })));
    return await send(input.email, subject, message, html, attachments) ? "email-sent" : "unavailable";
  } catch (error) {
    console.error("Ticket PDF email preparation failed", error instanceof Error ? error.name : "Unknown error");
    return "unavailable";
  }
}

async function send(to: string, subject: string, text: string, html: string | null, attachments: Array<{ filename: string; content: Buffer; contentType: string }>) {
  const resendApiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || process.env.GMAIL_USER;
  if (resendApiKey && from) {
    const sent = await sendWithResend({
      apiKey: resendApiKey,
      from,
      to,
      subject,
      text,
      html: html || text,
      attachments: attachments.map(attachment => ({ filename: attachment.filename, content: attachment.content, contentType: attachment.contentType })),
    });
    if (sent) return true;
  }

  const user = process.env.GMAIL_USER;
  const password = process.env.GMAIL_APP_PASSWORD;
  if (!user || !password) return false;
  try {
    const transporter = nodemailer.createTransport({ service: "gmail", auth: { user, pass: password.replace(/\s+/g, "") }, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 });
    await transporter.sendMail({ from: { name: "TIKÉT", address: user }, to, subject, text, ...(html ? { html } : {}), attachments });
    return true;
  } catch (error) {
    console.error("Ticket delivery email failed", error instanceof Error ? error.name : "Unknown error");
    return false;
  }
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

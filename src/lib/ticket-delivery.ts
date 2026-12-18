import "server-only";
import nodemailer from "nodemailer";

type DeliveryInput = {
  email: string | null;
  reference: string;
  eventName: string;
  eventDate: Date;
  delivery: string;
};

export async function sendTicketDeliveryNotice(input: DeliveryInput): Promise<"email-sent" | "physical-email-sent" | "physical" | "unavailable"> {
  if (input.delivery === "PHYSICAL") {
    if (!input.email) return "physical";
    const subject = `Your printed ticket is ready to collect: ${input.eventName}`;
    const message = `Your payment is approved. Your printed ticket will be available at the event entrance. Bring your booking reference ${input.reference} and the phone number used for booking. Event: ${input.eventName}, ${input.eventDate.toLocaleString("en", { dateStyle: "long", timeStyle: "short", timeZone: "Africa/Addis_Ababa" })}.`;
    return await send(input.email, subject, message, null) ? "physical-email-sent" : "unavailable";
  }

  if (!input.email) return "unavailable";
  const baseUrl = process.env.BETTER_AUTH_URL;
  if (!baseUrl) return "unavailable";
  const link = `${baseUrl.replace(/\/$/, "")}/registrations/${encodeURIComponent(input.reference)}`;
  const subject = `Your TIKÉT tickets for ${input.eventName}`;
  const message = `Your payment is approved and your tickets are ready. Open this secure booking link to view and download each ticket: ${link}\n\nBooking reference: ${input.reference}\nEvent: ${input.eventName}`;
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#17352d"><h1>Your tickets are ready</h1><p>Your payment for <b>${escapeHtml(input.eventName)}</b> is approved.</p><p><a href="${escapeHtml(link)}" style="display:inline-block;background:#176b45;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none">View and download tickets</a></p><p>Booking reference: <b>${escapeHtml(input.reference)}</b></p><p>Keep this link private. It gives access to your booking and tickets.</p></div>`;
  return await send(input.email, subject, message, html) ? "email-sent" : "unavailable";
}

async function send(to: string, subject: string, text: string, html: string | null) {
  const user = process.env.GMAIL_USER;
  const password = process.env.GMAIL_APP_PASSWORD;
  if (!user || !password) return false;
  try {
    const transporter = nodemailer.createTransport({ service: "gmail", auth: { user, pass: password.replace(/\s+/g, "") }, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 });
    await transporter.sendMail({ from: { name: "TIKÉT", address: user }, to, subject, text, ...(html ? { html } : {}) });
    return true;
  } catch (error) {
    console.error("Ticket delivery email failed", error instanceof Error ? error.name : "Unknown error");
    return false;
  }
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

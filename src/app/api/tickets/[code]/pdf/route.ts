import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import QRCode from "qrcode";
import { getTicketForToken } from "@/lib/tickets";
import { drawMixedPdfText } from "@/lib/pdf-mixed-text";

export const runtime = "nodejs";
const fontkit = createRequire(import.meta.url)("@pdf-lib/fontkit") as typeof import("@pdf-lib/fontkit");

export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const token = new URL(request.url).searchParams.get("token") || "";
  if (!token.startsWith(`${code}.`)) return new Response("Invalid ticket token", { status: 404 });
  const ticket = await getTicketForToken(token);
  if (!ticket || ticket.ticketCode !== code || ticket.status === "CANCELLED" || ticket.status === "REFUNDED") return new Response("Ticket not found", { status: 404 });

  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const page = pdf.addPage([900, 330]);
  const { height } = page.getSize();
  const deep = rgb(7/255, 61/255, 54/255), navy = rgb(16/255, 27/255, 54/255), gold = rgb(244/255, 197/255, 66/255), ivory = rgb(247/255, 241/255, 229/255);
  const fontBytes = await readFile(join(process.cwd(), "public/fonts/NotoSansEthiopic-Regular.ttf"));
  const unicodeFont = fontkit.create(fontBytes);
  const ethiopicFont = await pdf.embedFont(fontBytes, { subset: true });
  const serif = await pdf.embedFont(StandardFonts.TimesRoman);
  const sans = await pdf.embedFont(StandardFonts.Helvetica);
  const sansBold = await pdf.embedFont(StandardFonts.HelveticaBold);

  page.drawRectangle({ x: 0, y: 0, width: 900, height, color: navy });
  page.drawRectangle({ x: 0, y: 0, width: 265, height, color: deep });
  page.drawSvgPath("M 260 0 C 307 62 290 112 260 164 C 229 215 232 273 199 330 L 224 330 C 257 274 252 216 283 164 C 315 112 332 62 285 0 Z", { color: gold });
  page.drawRectangle({ x: 744, y: 0, width: 156, height, color: rgb(23/255,107/255,69/255) });

  drawMixedPdfText(page, ticket.participant.fullName, { x: 30, y: 274, size: 20, latinFont: sans, ethiopicFont, glyphFont: unicodeFont, color: gold, maxWidth: 215 });
  drawMixedPdfText(page, ticket.ticketCategory.name.toUpperCase(), { x: 32, y: 251, size: 9, latinFont: sansBold, ethiopicFont, glyphFont: unicodeFont, color: ivory, maxWidth: 215 });
  const qrBytes = await QRCode.toBuffer(token, { width: 300, margin: 1, errorCorrectionLevel: "Q" });
  const qr = await pdf.embedPng(qrBytes);
  page.drawImage(qr, { x: 33, y: 80, width: 113, height: 113 });
  page.drawText(ticket.ticketCode, { x: 32, y: 61, size: 8, font: sansBold, color: ivory });

  page.drawEllipse({ x: 360, y: 248, xScale: 27, yScale: 27, borderColor: gold, borderWidth: 1.5 });
  page.drawText("T", { x: 351, y: 239, size: 17, font: serif, color: gold });
  page.drawText("TIKÉT", { x: 398, y: 261, size: 12, font: serif, color: gold, maxWidth: 300 });
  drawMixedPdfText(page, ticket.event.name, { x: 398, y: 238, size: 17, latinFont: sans, ethiopicFont, glyphFont: unicodeFont, color: gold, maxWidth: 310 });
  page.drawText("DATE", { x: 425, y: 136, size: 8, font: sansBold, color: gold });
  drawMixedPdfText(page, ticket.event.startsAt.toLocaleDateString("am-ET", { dateStyle: "medium" }), { x: 425, y: 119, size: 10, latinFont: sans, ethiopicFont, glyphFont: unicodeFont, color: ivory, maxWidth: 260 });
  page.drawText("LOCATION", { x: 425, y: 96, size: 8, font: sansBold, color: gold });
  drawMixedPdfText(page, ticket.event.location, { x: 425, y: 79, size: 10, latinFont: sans, ethiopicFont, glyphFont: unicodeFont, color: ivory, maxWidth: 260 });
  page.drawText(ticket.status.replaceAll("_", " "), { x: 425, y: 48, size: 8, font: sansBold, color: ivory });
  page.drawText("TIKÉT", { x: 793, y: 166, size: 19, font: serif, color: gold, rotate: degrees(90) });
  drawMixedPdfText(page, ticket.event.startsAt.toLocaleDateString("am-ET", { dateStyle: "medium" }), { x: 842, y: 165, size: 8, latinFont: sans, ethiopicFont, glyphFont: unicodeFont, color: ivory, rotate: degrees(90) });
  drawMixedPdfText(page, ticket.event.location, { x: 861, y: 165, size: 7, latinFont: sans, ethiopicFont, glyphFont: unicodeFont, color: ivory, rotate: degrees(90), maxWidth: 135 });

  const bytes = await pdf.save();
  const body = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(body).set(bytes);
  return new Response(body, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${code}.pdf"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}

import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import ExcelJS from "exceljs";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { NextResponse } from "next/server";
import { requireSystemAdministrator } from "@/lib/authorization";
import { PLATFORM_ORGANIZATION_ID } from "@/lib/platform";
import { prisma } from "@/lib/prisma";
import { drawMixedPdfText } from "@/lib/pdf-mixed-text";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const fontkit = createRequire(import.meta.url)("@pdf-lib/fontkit") as typeof import("@pdf-lib/fontkit");

type ExportRow = {
  attendee: string; email: string; phone: string; contactName: string; contactEmail: string;
  contactPhone: string; bookingReference: string; ticketType: string; ticketCode: string;
  ticketStatus: string; paymentMethod: string; amount: number; currency: string;
  transactionReference: string; paidAt: Date | null; submittedAt: Date;
};

function safeName(value: string) {
  return value.normalize("NFKD").replace(/[^\w-]+/g, "-").replace(/^-|-$/g, "").slice(0, 70) || "event";
}

function response(bytes: Uint8Array, type: string, filename: string) {
  const body = new Uint8Array(bytes.byteLength);
  body.set(bytes);
  return new Response(body, { headers: {
    "Content-Type": type,
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Content-Length": String(body.byteLength),
    "Cache-Control": "private, no-store, no-transform",
    "X-Content-Type-Options": "nosniff",
  } });
}

type ExportLanguage = "en" | "am";

const translations = {
  en: {
    paidAttendees: "Paid attendees",
    approvedPayments: "Paid attendees with approved payments",
    columns: ["Attendee name", "Attendee email", "Attendee phone", "Booking contact", "Contact email", "Contact phone", "Booking reference", "Ticket type", "Ticket code", "Ticket status", "Payment method", "Amount", "Currency", "Transaction reference", "Paid at", "Submitted at"],
    pdfColumns: ["Attendee", "Email", "Phone", "Ticket type", "Booking ref", "Ticket code", "Amount", "Method", "Transaction ref", "Paid date"],
    empty: "No approved paid attendees for this event.",
    summary: (count: number, exported: string, page: number, total: number) => `Paid attendees: ${count.toLocaleString()}  |  Exported ${exported}  |  Page ${page}/${total}`,
  },
  am: {
    paidAttendees: "የተከፈሉ ተሳታፊዎች",
    approvedPayments: "ክፍያቸው የጸደቀ ተሳታፊዎች",
    columns: ["የተሳታፊ ስም", "የተሳታፊ ኢሜይል", "የተሳታፊ ስልክ", "የቦታ ማስያዣ ተጠሪ", "የተጠሪ ኢሜይል", "የተጠሪ ስልክ", "የቦታ ማስያዣ ቁጥር", "የቲኬት አይነት", "የቲኬት ኮድ", "የቲኬት ሁኔታ", "የክፍያ ዘዴ", "መጠን", "ገንዘብ", "የግብይት ቁጥር", "የተከፈለበት ቀን", "የቀረበበት ቀን"],
    pdfColumns: ["ተሳታፊ", "ኢሜይል", "ስልክ", "የቲኬት አይነት", "ማስያዣ ቁጥር", "የቲኬት ኮድ", "መጠን", "ዘዴ", "የግብይት ቁጥር", "የተከፈለበት ቀን"],
    empty: "ለዚህ ዝግጅት የተጸደቀ ክፍያ ያለው ተሳታፊ የለም።",
    summary: (count: number, exported: string, page: number, total: number) => `የተከፈሉ ተሳታፊዎች: ${count.toLocaleString()}  |  የወጣበት ${exported}  |  ገጽ ${page}/${total}`,
  },
} as const;

async function makeExcel(eventName: string, rows: ExportRow[], language: ExportLanguage) {
  const labels = translations[language];
  const book = new ExcelJS.Workbook();
  book.creator = "TIKÉT";
  book.created = new Date();
  const sheet = book.addWorksheet(labels.paidAttendees);
  sheet.columns = [
    ...labels.columns.map((header, index) => ({ header, key: ["attendee", "email", "phone", "contactName", "contactEmail", "contactPhone", "bookingReference", "ticketType", "ticketCode", "ticketStatus", "paymentMethod", "amount", "currency", "transactionReference", "paidAt", "submittedAt"][index], width: [26, 30, 19, 24, 30, 19, 23, 24, 22, 17, 22, 16, 12, 26, 23, 23][index] })),
  ];
  sheet.spliceRows(1, 0, [eventName, labels.approvedPayments]);
  sheet.mergeCells("A1:P1");
  sheet.mergeCells("A2:P2");
  sheet.getRow(1).font = { bold: true, size: 16, color: { argb: "FF073D36" } };
  sheet.getRow(2).font = { italic: true, color: { argb: "FF66736B" } };
  sheet.getRow(3).font = { bold: true, color: { argb: "FFFFFFFF" } };
  sheet.getRow(3).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF176B45" } };
  sheet.views = [{ state: "frozen", ySplit: 3 }];
  sheet.autoFilter = { from: "A3", to: "P3" };
  for (const row of rows) sheet.addRow({
    ...row,
    amount: row.amount,
    paidAt: row.paidAt?.toISOString() ?? "",
    submittedAt: row.submittedAt.toISOString(),
  });
  sheet.getColumn("amount").numFmt = "#,##0.00";
  const out = await book.xlsx.writeBuffer();
  return new Uint8Array(out);
}

async function makePdf(eventName: string, rows: ExportRow[], language: ExportLanguage) {
  const labels = translations[language];
  const pdf = await PDFDocument.create();
  pdf.setTitle(`${eventName} — Paid attendees`);
  pdf.setAuthor("TIKÉT");
  pdf.registerFontkit(fontkit);
  const fontBytes = await readFile(join(process.cwd(), "public/fonts/NotoSansEthiopic-Regular.ttf"));
  const unicode = fontkit.create(fontBytes);
  const font = await pdf.embedFont(fontBytes, { subset: true });
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const widths = [100, 105, 58, 78, 75, 68, 55, 58, 100, 105] as const;
  const columns = labels.pdfColumns.map((label, index) => [label, widths[index]] as const);
  const pageWidth = 846, pageHeight = 595, left = 22, top = 555, rowHeight = 20;
  const perPage = 23;
  const deep = rgb(7 / 255, 61 / 255, 54 / 255), muted = rgb(.36, .40, .38), line = rgb(.84, .87, .84);
  const pages = Math.max(1, Math.ceil(rows.length / perPage));
  for (let pageIndex = 0; pageIndex < pages; pageIndex++) {
    const page = pdf.addPage([pageWidth, pageHeight]);
    const first = pageIndex * perPage;
    drawMixedPdfText(page, eventName, { x: left, y: top, size: 15, latinFont: regular, ethiopicFont: font, glyphFont: unicode, color: deep, maxWidth: 800 });
    const exported = new Date().toLocaleString(language === "am" ? "am-ET" : "en-GB", { timeZone: "Africa/Addis_Ababa" });
    drawMixedPdfText(page, labels.summary(rows.length, exported, pageIndex + 1, pages), { x: left, y: top - 19, size: 7, latinFont: regular, ethiopicFont: font, glyphFont: unicode, color: muted, maxWidth: 800 });
    let x = left;
    const headerY = top - 45;
    page.drawRectangle({ x: left, y: headerY - 5, width: 802, height: 19, color: deep });
    for (const [label, width] of columns) {
      drawMixedPdfText(page, label, { x: x + 3, y: headerY, size: 6.2, latinFont: bold, ethiopicFont: font, glyphFont: unicode, color: rgb(1, 1, 1), maxWidth: width - 6 });
      x += width;
    }
    const batch = rows.slice(first, first + perPage);
    batch.forEach((row, index) => {
      const y = headerY - 18 - index * rowHeight;
      if (index % 2 === 1) page.drawRectangle({ x: left, y: y - 5, width: 802, height: rowHeight, color: rgb(.96, .97, .95) });
      const values = [row.attendee, row.email, row.phone, row.ticketType, row.bookingReference, row.ticketCode,
        `${row.amount.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${row.currency}`, row.paymentMethod,
        row.transactionReference, (row.paidAt ?? row.submittedAt).toLocaleDateString("en-GB", { timeZone: "Africa/Addis_Ababa" })];
      let cellX = left;
      values.forEach((value, cellIndex) => {
        const width = columns[cellIndex][1];
        drawMixedPdfText(page, value || "—", { x: cellX + 3, y, size: 5.7, latinFont: regular, ethiopicFont: font, glyphFont: unicode, color: muted, maxWidth: width - 6 });
        cellX += width;
      });
      page.drawLine({ start: { x: left, y: y - 7 }, end: { x: left + 802, y: y - 7 }, thickness: .35, color: line });
    });
    if (rows.length === 0) drawMixedPdfText(page, labels.empty, { x: left, y: headerY - 36, size: 9, latinFont: regular, ethiopicFont: font, glyphFont: unicode, color: muted, maxWidth: 800 });
  }
  return pdf.save();
}

export async function GET(request: Request, { params }: { params: Promise<{ eventId: string }> }) {
  try {
    await requireSystemAdministrator();
  } catch {
    return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
  }
  const { eventId } = await params;
  const search = new URL(request.url).searchParams;
  const format = search.get("format");
  const language: ExportLanguage = search.get("language") === "am" ? "am" : "en";
  if (format !== "xlsx" && format !== "pdf") return NextResponse.json({ error: "Choose xlsx or pdf format." }, { status: 400 });

  const event = await prisma.event.findFirst({ where: { id: eventId, organizationId: PLATFORM_ORGANIZATION_ID }, select: { id: true, name: true } });
  if (!event) return NextResponse.json({ error: "Event not found." }, { status: 404 });
  const registrations = await prisma.registration.findMany({
    where: {
      eventId: event.id,
      organizationId: PLATFORM_ORGANIZATION_ID,
      status: "APPROVED",
      expectedAmount: { gt: 0 },
      payments: { some: { status: "APPROVED" } },
    },
    include: {
      participants: { include: { ticketCategory: { select: { name: true } }, ticket: { select: { ticketCode: true, status: true } } } },
      payments: { where: { status: "APPROVED" }, orderBy: [{ reviewedAt: "desc" }, { submittedAt: "desc" }], take: 1, include: { paymentMethod: { select: { name: true, currency: true } } } },
    },
    orderBy: { createdAt: "asc" },
  });
  const rows: ExportRow[] = registrations.flatMap(registration => {
    const payment = registration.payments[0];
    if (!payment) return [];
    return registration.participants.map(participant => ({
      attendee: participant.fullName,
      email: participant.email || registration.contactEmail || "",
      phone: participant.phone || registration.contactPhone,
      contactName: registration.contactName,
      contactEmail: registration.contactEmail || "",
      contactPhone: registration.contactPhone,
      bookingReference: registration.reference,
      ticketType: participant.ticketCategory.name,
      ticketCode: participant.ticket?.ticketCode || "",
      ticketStatus: participant.ticket?.status || "NOT ISSUED",
      paymentMethod: payment.paymentMethod.name,
      amount: Number(payment.amount),
      currency: payment.destinationSnapshot && typeof payment.destinationSnapshot === "object" && "currency" in payment.destinationSnapshot
        ? String(payment.destinationSnapshot.currency) : payment.paymentMethod.currency,
      transactionReference: payment.transactionReference || "",
      paidAt: payment.paidAt,
      submittedAt: payment.submittedAt,
    }));
  });

  const fileName = `${safeName(event.name)}-paid-attendees${language === "am" ? "-am" : ""}`;
  if (format === "xlsx") return response(await makeExcel(event.name, rows, language), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", `${fileName}.xlsx`);
  return response(await makePdf(event.name, rows, language), "application/pdf", `${fileName}.pdf`);
}

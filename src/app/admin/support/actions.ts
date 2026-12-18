"use server";

import nodemailer from "nodemailer";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireSystemAdministrator } from "@/lib/authorization";
import { withRlsTransaction } from "@/lib/prisma";

export async function respondToSupportRequest(formData: FormData) {
  let actor;
  try { actor = await requireSystemAdministrator(); } catch { redirect("/admin/login"); }
  const input = z.object({ requestId: z.string().min(1).max(100), status: z.enum(["IN_PROGRESS", "RESOLVED"]), reply: z.string().trim().min(3).max(4000) }).parse(Object.fromEntries(formData));
  const request = await withRlsTransaction(async tx => {
    const current = await tx.supportRequest.findUnique({ where: { id: input.requestId }, select: { id: true, userId: true, contactEmail: true, subject: true } });
    if (!current) return null;
    const now = new Date();
    await tx.supportRequest.update({ where: { id: current.id }, data: { status: input.status, adminReply: input.reply, respondedById: actor.id, respondedAt: now } });
    if (current.userId) await tx.notification.create({ data: { userId: current.userId, type: "SUPPORT_REPLY", title: "TIKÉT support replied", body: `There is an update to your support request: ${current.subject}`, data: { href: "/help", supportRequestId: current.id } } });
    await tx.auditLog.create({ data: { actorId: actor.id, action: "SUPPORT_REQUEST_REPLIED", targetType: "SupportRequest", targetId: current.id, metadata: { status: input.status } } });
    return current;
  });
  if (request?.contactEmail) {
    const gmailUser = process.env.GMAIL_USER;
    const gmailAppPassword = process.env.GMAIL_APP_PASSWORD;
    if (gmailUser && gmailAppPassword) {
      const transporter = nodemailer.createTransport({ service: "gmail", auth: { user: gmailUser, pass: gmailAppPassword.replace(/\s+/g, "") }, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 });
      await transporter.sendMail({ from: { name: "TIKÉT Support", address: gmailUser }, to: request.contactEmail, subject: `TIKÉT support: ${request.subject}`, text: `TIKÉT customer support\n\n${input.reply}\n\nRequest status: ${input.status.replaceAll("_", " ")}` });
    }
  }
  revalidatePath("/admin/support");
  revalidatePath("/admin");
  revalidatePath("/help");
}

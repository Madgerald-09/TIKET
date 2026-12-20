import { AuthorizationError, requireOrganizationRole, requireUser } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import { readPrivateObject } from "@/lib/storage";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const key = url.searchParams.get("key") || "";
  if (!key.startsWith("payment-proofs/")) return new Response("Not found", { status: 404 });
  let actor: Awaited<ReturnType<typeof requireUser>>["user"];
  try {
    ({ user: actor } = await requireUser());
  } catch (error) {
    if (error instanceof AuthorizationError) return new Response("Not found", { status: 404 });
    throw error;
  }
  const [proof, clarification] = await Promise.all([
    prisma.paymentProof.findUnique({
      where: { objectKey: key },
      select: { contentType: true, originalName: true, payment: { select: { organizationId: true } } },
    }),
    prisma.paymentClarification.findUnique({
      where: { objectKey: key },
      select: { contentType: true, originalName: true, payment: { select: { organizationId: true } } },
    }),
  ]);
  const file = proof || clarification;
  if (!file) return new Response("Not found", { status: 404 });
  if (actor.systemRole !== "SUPER_ADMIN") {
    try {
      await requireOrganizationRole(file.payment.organizationId, ["CHURCH_ADMIN", "PAYMENT_VERIFIER"]);
    } catch (error) {
      if (error instanceof AuthorizationError) return new Response("Not found", { status: 404 });
      throw error;
    }
  }
  let bytes: Uint8Array;
  try {
    bytes = await readPrivateObject(key);
  } catch {
    return new Response("Attachment is no longer available in storage.", { status: 404 });
  }
  const body = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(body).set(bytes);
  const filename = (file.originalName || "payment-attachment").replace(/[\r\n"\\]/g, "_");
  return new Response(body, { headers: {
    "Content-Type": file.contentType || "application/octet-stream",
    "Content-Disposition": `inline; filename="${filename}"`,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}

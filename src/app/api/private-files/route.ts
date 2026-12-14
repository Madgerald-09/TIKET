import { AuthorizationError, requireSystemAdministrator } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import { readPrivateObject, verifyPrivateFileSignature } from "@/lib/storage";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const key = url.searchParams.get("key") || "";
  const expires = url.searchParams.get("expires") || "";
  const signature = url.searchParams.get("signature") || "";
  if (!key.startsWith("payment-proofs/") || !verifyPrivateFileSignature(key, expires, signature)) return new Response("Not found", { status: 404 });
  try {
    await requireSystemAdministrator();
  } catch (error) {
    if (error instanceof AuthorizationError) return new Response("Not found", { status: 404 });
    throw error;
  }
  const proof = await prisma.paymentProof.findUnique({
    where: { objectKey: key },
    select: { contentType: true, originalName: true },
  });
  if (!proof) return new Response("Not found", { status: 404 });
  const bytes = await readPrivateObject(key);
  const body = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(body).set(bytes);
  return new Response(body, { headers: { "Content-Type": proof.contentType, "Content-Disposition": `inline; filename="${proof.originalName.replace(/[\r\n"\\]/g, "_")}"`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}

import { getCurrentSession } from "@/lib/authorization";
import { authPrisma } from "@/lib/auth-prisma";
import { isProfilePhotoObjectKey, readPrivateObject } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getCurrentSession();
  if (!session || session.user.banned) return new Response("Not found", { status: 404 });
  const user = await authPrisma.user.findUnique({ where: { id: session.user.id }, select: { image: true } });
  const key = user?.image || "";
  if (!isProfilePhotoObjectKey(key) || key.split("/")[1] !== session.user.id) return new Response("Not found", { status: 404 });
  try {
    const bytes = await readPrivateObject(key);
    const contentType = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
      ? "image/jpeg"
      : bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
        ? "image/png"
        : new TextDecoder().decode(bytes.slice(0, 4)) === "RIFF" && new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP"
          ? "image/webp"
          : null;
    if (!contentType) return new Response("Invalid profile photo", { status: 415 });
    const body = new Uint8Array(bytes.byteLength);
    body.set(bytes);
    return new Response(body, { headers: {
      "Content-Type": contentType,
      "Content-Length": String(body.byteLength),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
    } });
  } catch {
    return new Response("Profile photo unavailable", { status: 404 });
  }
}

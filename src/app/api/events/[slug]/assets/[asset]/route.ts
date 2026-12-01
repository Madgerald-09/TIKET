import { z } from "zod";
import { AuthorizationError, requireOrganizationRole, requireSystemAdministrator } from "@/lib/authorization";
import { prisma } from "@/lib/prisma";
import { readEventAsset } from "@/lib/storage";

export const runtime = "nodejs";

const assetSnapshot = z.object({
  posterKey: z.string().nullable().optional(),
  posterContentType: z.string().nullable().optional(),
  termsFileKey: z.string().nullable().optional(),
  termsFileName: z.string().nullable().optional(),
});

const imageContentTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

function safeFilename(filename: string) {
  return filename.replace(/[\r\n"\\/]/g, "_").slice(0, 180) || "event-terms.pdf";
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string; asset: string }> },
) {
  const { slug, asset } = await params;
  if (asset !== "poster" && asset !== "terms") return new Response("Not found", { status: 404 });

  const event = await prisma.event.findFirst({
    where: { slug },
    select: {
      id: true,
      organizationId: true,
      status: true,
      posterKey: true,
      posterContentType: true,
      termsFileKey: true,
      termsFileName: true,
      organization: { select: { status: true } },
    },
  });
  if (!event) return new Response("Not found", { status: 404 });

  const approvalId = new URL(request.url).searchParams.get("approvalId");
  let posterKey = event.posterKey;
  let posterContentType = event.posterContentType;
  let termsFileKey = event.termsFileKey;
  let termsFileName = event.termsFileName;
  let isPublic = event.status === "PUBLISHED" && event.organization.status === "VERIFIED";

  if (approvalId) {
    try {
      await requireSystemAdministrator();
    } catch (error) {
      if (error instanceof AuthorizationError) return new Response("Not found", { status: 404 });
      throw error;
    }
    const approval = await prisma.eventApproval.findFirst({
      where: { id: approvalId, eventId: event.id, status: "PENDING" },
      select: { snapshot: true },
    });
    const parsedSnapshot = assetSnapshot.safeParse(approval?.snapshot);
    if (!parsedSnapshot.success) return new Response("Not found", { status: 404 });
    posterKey = parsedSnapshot.data.posterKey || null;
    posterContentType = parsedSnapshot.data.posterContentType || null;
    termsFileKey = parsedSnapshot.data.termsFileKey || null;
    termsFileName = parsedSnapshot.data.termsFileName || null;
    isPublic = false;
  } else if (!isPublic) {
    try {
      await requireOrganizationRole(event.organizationId, ["CHURCH_ADMIN"]);
    } catch (error) {
      if (error instanceof AuthorizationError) return new Response("Not found", { status: 404 });
      throw error;
    }
  }

  const objectKey = asset === "poster" ? posterKey : termsFileKey;
  const contentType = asset === "poster" ? posterContentType : "application/pdf";
  if (!objectKey || !contentType || (asset === "poster" && !imageContentTypes.has(contentType)) || (asset === "terms" && contentType !== "application/pdf")) {
    return new Response("Not found", { status: 404 });
  }

  const bytes = await readEventAsset(objectKey, event.organizationId);
  const body = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(body).set(bytes);
  const filename = safeFilename(termsFileName || "event-terms.pdf");
  return new Response(body, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": asset === "poster" ? "inline" : `attachment; filename="${filename}"`,
      "Cache-Control": isPublic ? "public, max-age=300" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}

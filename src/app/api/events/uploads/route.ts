import { z } from "zod";
import { AuthorizationError, requireOrganizationRole } from "@/lib/authorization";
import { organizationIdInput } from "@/lib/organization-id";
import { createEventAssetUploadUrl, EventAssetError } from "@/lib/storage";

export const runtime = "nodejs";

const uploadRequest = z.object({
  organizationId: organizationIdInput,
  kind: z.enum(["poster", "terms"]),
  contentType: z.string().min(1).max(100),
  sizeBytes: z.number().int().positive(),
});

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ message: "Invalid upload request." }, { status: 400 });
  }
  const parsed = uploadRequest.safeParse(payload);
  if (!parsed.success) return Response.json({ message: "Invalid upload request." }, { status: 400 });

  try {
    const scope = await requireOrganizationRole(parsed.data.organizationId, ["CHURCH_ADMIN"]);
    if (scope.organization.status !== "VERIFIED") {
      return Response.json({ message: "Your organization must be verified to upload event files." }, { status: 403 });
    }
    const upload = await createEventAssetUploadUrl(
      parsed.data.organizationId,
      parsed.data.kind,
      parsed.data.contentType,
      parsed.data.sizeBytes,
    );
    return Response.json(upload, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof AuthorizationError) return Response.json({ message: error.message }, { status: 403 });
    if (error instanceof EventAssetError) return Response.json({ message: error.message }, { status: 400 });
    throw error;
  }
}

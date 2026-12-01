import { z } from "zod";

export const organizationReviewInput = z.object({
  organizationId: z.union([z.cuid(), z.uuid()]),
  verificationId: z.cuid(),
  decision: z.enum(["APPROVED", "REJECTED", "MORE_INFO_REQUESTED"]),
  reason: z.string().trim().max(1000).optional(),
});

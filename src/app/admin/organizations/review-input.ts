import { z } from "zod";
import { organizationIdInput } from "../../../lib/organization-id.ts";

export const organizationReviewInput = z.object({
  organizationId: organizationIdInput,
  verificationId: z.cuid(),
  submittedAt: z.coerce.date(),
  decision: z.enum(["APPROVED", "REJECTED", "MORE_INFO_REQUESTED"]),
  reason: z.string().trim().max(1000).optional(),
}).superRefine((input, context) => {
  if (input.decision !== "APPROVED" && !input.reason) {
    context.addIssue({ code: "custom", path: ["reason"], message: "A reason is required for this decision." });
  }
});

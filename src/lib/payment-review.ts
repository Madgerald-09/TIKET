export type PaymentReviewDecision = "APPROVED" | "REJECTED" | "MORE_INFO_REQUESTED";
export type PaymentReviewBlock = "already-reviewed" | "amount-mismatch" | "note-required";

export function getPaymentReviewBlock(input: {
  status: string;
  reviewedAt: Date | null;
  latestClarificationAt: Date | null;
  decision: PaymentReviewDecision;
  amountMatches: boolean;
  note?: string;
}): PaymentReviewBlock | null {
  if (input.status === "MORE_INFO_REQUESTED") {
    if (!input.latestClarificationAt || !input.reviewedAt || input.latestClarificationAt <= input.reviewedAt) return "already-reviewed";
  } else if (input.status !== "PENDING") {
    return "already-reviewed";
  }
  if (!input.amountMatches) return "amount-mismatch";
  if (input.decision !== "APPROVED" && !input.note?.trim()) return "note-required";
  return null;
}

export function registrationStatusForPaymentDecision(decision: PaymentReviewDecision) {
  return decision === "APPROVED" ? "APPROVED" : decision === "REJECTED" ? "REJECTED" : "PAYMENT_PENDING";
}

export function shouldIssueTicketsForPaymentDecision(decision: PaymentReviewDecision) {
  return decision === "APPROVED";
}

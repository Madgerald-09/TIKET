import { withDatabaseContext, withRlsTransaction } from "@/lib/prisma";
export { isPaidPaymentRegistration } from "@/lib/payment-page-eligibility";

/**
 * Load the public payment view with the same explicit, signed transaction
 * context used by the payment runtime check. Keeping the registration and its
 * related payment data inside one transaction also keeps RLS context local to
 * every part of the query.
 */
export function loadPaymentPageRegistration(reference: string) {
  return withDatabaseContext({ registrationReference: reference }, () =>
    withRlsTransaction(tx => tx.registration.findUnique({
      where: { reference },
      include: {
        event: { select: { name: true, startsAt: true, location: true, currency: true } },
        payments: {
          orderBy: { submittedAt: "desc" },
          take: 10,
          select: {
            id: true,
            status: true,
            amount: true,
            submittedAt: true,
            reviewedAt: true,
            transactionReference: true,
            verificationNote: true,
            destinationSnapshot: true,
          },
        },
        paymentMethod: true,
      },
    })),
  );
}

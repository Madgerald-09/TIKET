export type CheckoutMethod = {
  id: string;
  name: string;
  accountHolder: string | null;
  accountNumber: string | null;
  instructions: string;
  externalUrl: string | null;
  currency: string;
};

export function calculateEventCheckout(input: { paymentMode: "FREE" | "PAID"; unitPrice: number; quantity: number }) {
  if (!Number.isFinite(input.unitPrice) || !Number.isInteger(input.quantity) || input.quantity < 1) throw new Error("Invalid ticket price or quantity.");
  if (input.paymentMode === "FREE" && input.unitPrice !== 0) throw new Error("Free events cannot have paid ticket types.");
  if (input.paymentMode === "PAID" && input.unitPrice <= 0) throw new Error("Paid events must have a positive ticket price.");
  return { free: input.paymentMode === "FREE", amount: input.unitPrice * input.quantity };
}

export function snapshotPaymentDestination(method: CheckoutMethod) {
  return {
    paymentMethodId: method.id,
    provider: method.name,
    accountHolder: method.accountHolder,
    accountNumber: method.accountNumber,
    instructions: method.instructions,
    externalUrl: method.externalUrl,
    currency: method.currency,
  };
}

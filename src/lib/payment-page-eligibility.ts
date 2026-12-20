export function isPaidPaymentRegistration<T extends { expectedAmount: unknown }>(
  registration: T | null,
): registration is T {
  return registration !== null && Number(registration.expectedAmount) > 0;
}

export type RegistrationEmailDelivery = "email-sent" | "unavailable";

export function getRegistrationSuccessPath(
  reference: string,
  free: boolean,
  delivery?: RegistrationEmailDelivery,
) {
  const bookingPath = `/registrations/${encodeURIComponent(reference)}`;
  if (!free) return `${bookingPath}/payment`;
  return delivery ? `${bookingPath}?delivery=${encodeURIComponent(delivery)}` : bookingPath;
}

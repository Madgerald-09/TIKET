/** Normalize common formatting characters before comparing customer phone numbers. */
export function normalizePhoneForMatch(value: string): string {
  return value.replace(/[\s()-]/g, "");
}

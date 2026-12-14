export const PLATFORM_ORGANIZATION_ID = "tiket-platform";

export const PLATFORM_LOCALES = ["am", "en"] as const;
export type PlatformLocale = typeof PLATFORM_LOCALES[number];

export function isPlatformLocale(value: unknown): value is PlatformLocale {
  return value === "am" || value === "en";
}

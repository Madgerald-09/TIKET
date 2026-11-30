export function getAuthTrustedOrigins(baseURL: string, isProduction: boolean): string[] {
  const baseOrigin = new URL(baseURL).origin;
  return isProduction
    ? [baseOrigin]
    : [...new Set([baseOrigin, "http://localhost:3000", "http://localhost:3001"])];
}

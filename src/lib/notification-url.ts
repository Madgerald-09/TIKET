export function getInternalNotificationHref(data: unknown) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return "/notifications";
  const href = (data as Record<string, unknown>).href;
  if (
    typeof href !== "string"
    || !href.startsWith("/")
    || href.startsWith("//")
    || href.includes("\\")
    || /[\u0000-\u001f]/.test(href)
  ) {
    return "/notifications";
  }
  return href;
}

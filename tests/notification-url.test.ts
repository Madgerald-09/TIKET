import assert from "node:assert/strict";
import test from "node:test";
import { getInternalNotificationHref } from "../src/lib/notification-url.ts";

test("notification links allow internal application paths", () => {
  assert.equal(getInternalNotificationHref({ href: "/dashboard" }), "/dashboard");
  assert.equal(getInternalNotificationHref({ href: "/registrations/TK-2026-123" }), "/registrations/TK-2026-123");
});

test("notification links reject external and malformed destinations", () => {
  for (const href of ["https://example.com", "//example.com", "/\\example.com", "/notifications\nLocation: https://example.com"]) {
    assert.equal(getInternalNotificationHref({ href }), "/notifications");
  }
  assert.equal(getInternalNotificationHref(null), "/notifications");
  assert.equal(getInternalNotificationHref({ href: 42 }), "/notifications");
});

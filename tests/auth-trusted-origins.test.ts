import assert from "node:assert/strict";
import test from "node:test";
import { getAuthTrustedOrigins } from "../src/lib/auth-trusted-origins.ts";

test("development permits only the configured origin and localhost ports 3000 and 3001", () => {
  assert.deepEqual(getAuthTrustedOrigins("http://localhost:3000/path", false), ["http://localhost:3000", "http://localhost:3001"]);
  assert.deepEqual(getAuthTrustedOrigins("https://preview.example.test", false), ["https://preview.example.test", "http://localhost:3000", "http://localhost:3001"]);
});

test("production trusts only the configured Better Auth origin", () => {
  assert.deepEqual(getAuthTrustedOrigins("https://tiket.example.test/auth", true), ["https://tiket.example.test"]);
});

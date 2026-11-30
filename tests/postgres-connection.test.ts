import assert from "node:assert/strict";
import test from "node:test";
import { securePostgresConnectionString } from "../src/lib/postgres-connection.ts";

test("remote postgres URLs always verify the full TLS certificate", () => {
  for (const mode of [undefined, "prefer", "require", "verify-ca"]) {
    const url = new URL("postgresql://user:pass@db.example.test/app");
    if (mode) url.searchParams.set("sslmode", mode);
    const result = new URL(securePostgresConnectionString(url.toString()));
    assert.equal(result.searchParams.get("sslmode"), "verify-full");
    assert.equal(result.username, "user");
    assert.equal(result.password, "pass");
  }
});

test("remote postgres URLs cannot disable TLS verification", () => {
  assert.throws(() => securePostgresConnectionString("postgresql://user:pass@db.example.test/app?sslmode=disable"), /must verify TLS/);
});

test("local postgres URLs remain suitable for local development", () => {
  const local = "postgresql://user:pass@localhost/app";
  assert.equal(securePostgresConnectionString(local), local);
});

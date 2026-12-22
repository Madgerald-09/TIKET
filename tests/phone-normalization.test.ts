import test from "node:test";
import assert from "node:assert/strict";
import { normalizePhoneForMatch } from "../src/lib/phone-normalization.ts";

test("phone matching ignores spaces, parentheses and hyphens without dropping the country prefix", () => {
  assert.equal(normalizePhoneForMatch("+251 900-000-111"), normalizePhoneForMatch("+251900000111"));
});

test("phone matching keeps different country prefixes distinct", () => {
  assert.notEqual(normalizePhoneForMatch("+251900000111"), normalizePhoneForMatch("+234900000111"));
});

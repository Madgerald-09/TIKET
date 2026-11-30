import assert from "node:assert/strict";
import test from "node:test";
import { csvCell, toCsv } from "../src/lib/csv.ts";

test("CSV cells quote delimiters, quotes and line breaks", () => {
  assert.equal(csvCell('Church, "North"\nMain'), '"Church, ""North""\nMain"');
});

test("CSV cells neutralize spreadsheet formulas", () => {
  assert.equal(csvCell("=HYPERLINK(\"https://attacker.invalid\")"), '"\'=HYPERLINK(""https://attacker.invalid"")"');
  assert.equal(csvCell("  @SUM(A1:A2)"), '"\'  @SUM(A1:A2)"');
  assert.equal(csvCell("-1"), '"\'-1"');
});

test("CSV report has a UTF-8 BOM and CRLF records", () => {
  assert.equal(toCsv([["name", "amount"], ["A", 12]]), '\uFEFF"name","amount"\r\n"A","12"');
});

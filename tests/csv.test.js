import test from "node:test";
import assert from "node:assert";
import { toCsv } from "../js/core/csv.js";

test("toCsv returns empty string for empty rows array", () => {
  assert.strictEqual(toCsv([]), "");
});

test("toCsv formats plain rows with CRLF line endings", () => {
  const csv = toCsv([
    ["Item", "Qty", "Cost"],
    ["Widget", 10, 25.5]
  ]);
  assert.strictEqual(csv, "Item,Qty,Cost\r\nWidget,10,25.5");
});

test("toCsv quotes fields containing commas, quotes, CR, or LF and doubles inner quotes", () => {
  const csv = toCsv([
    ["a,b", "say \"hi\"", "line1\nline2", "win\rline"]
  ]);
  assert.strictEqual(csv, "\"a,b\",\"say \"\"hi\"\"\",\"line1\nline2\",\"win\rline\"");
});

test("toCsv renders null and undefined as empty fields", () => {
  const csv = toCsv([
    ["first", null, undefined, "last"]
  ]);
  assert.strictEqual(csv, "first,,,last");
});

test("toCsv keeps real numbers including negative numbers unchanged", () => {
  const csv = toCsv([
    [0, -0, -42.75, 1000, NaN, Infinity]
  ]);
  assert.strictEqual(csv, "0,0,-42.75,1000,,");
});

test("toCsv prefixes string fields starting with =, +, -, or @ with a single quote", () => {
  const csv = toCsv([
    ["=SUM(A1:A2)", "+1+2", "-3+4", "@cmd|test", "=1,2"]
  ]);
  assert.strictEqual(csv, "'=SUM(A1:A2),'+1+2,'-3+4,'@cmd|test,\"'=1,2\"");
});

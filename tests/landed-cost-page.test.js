import test from "node:test";
import assert from "node:assert";
import { compute, toInputs, SAMPLE, NAMES } from "../tools/landed-cost/tool.js";

test("sample data gives the hand-checked landed cost per unit", () => {
  const out = compute(SAMPLE);
  assert.ok(out.ok);
  assert.strictEqual(out.highlight.value, "15.88");
  assert.ok(out.highlight.sub.includes("15,884.79"));
  assert.strictEqual(out.rows.at(-1).label, "Total landed cost");
  assert.strictEqual(out.rows.at(-1).value, "15,884.79");
});

test("blank optional fields count as zero; blank required fields are errors", () => {
  const ok = compute({ ...Object.fromEntries(NAMES.map((n) => [n, ""])), quantity: "10", unitCost: "5" });
  assert.ok(ok.ok);
  assert.strictEqual(ok.rows.at(-1).value, "50");
  const bad = compute({ ...Object.fromEntries(NAMES.map((n) => [n, ""])), unitCost: "5" });
  assert.strictEqual(bad.ok, false);
});

test("text in a number field is an error, not a crash", () => {
  const bad = compute({ ...SAMPLE, freight: "lots" });
  assert.strictEqual(bad.ok, false);
  assert.ok(bad.errors.some((e) => e.includes("Freight")));
});

test("recoverable VAT changes the total and the VAT label", () => {
  const out = compute({ ...SAMPLE, vatRecoverable: "yes" });
  assert.strictEqual(out.rows.at(-1).value, "13,891.13");
  assert.ok(out.rows.some((r) => r.label.includes("recoverable")));
  assert.strictEqual(toInputs({ ...SAMPLE, vatRecoverable: "yes" }).vatRecoverable, true);
});

test("csv rows include inputs, results and working", () => {
  const out = compute(SAMPLE);
  assert.ok(out.csvRows.some((r) => r[0] === "Quantity" && r[1] === 1000));
  assert.ok(out.csvRows.some((r) => r[0] === "Total landed cost"));
});

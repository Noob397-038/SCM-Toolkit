import test from "node:test";
import assert from "node:assert";
import { compute, toInput, SAMPLE, NAMES } from "../tools/supplier-scorecard/tool.js";

const blank = Object.fromEntries(NAMES.map((n) => [n, ""]));

test("sample data ranks B first with a lead of 0.15", () => {
  const out = compute(SAMPLE);
  assert.ok(out.ok);
  assert.strictEqual(out.highlight.value, "Supplier B");
  assert.ok(out.highlight.sub.includes("3.85"));
  assert.ok(out.highlight.sub.includes("0.15"));
  assert.deepStrictEqual(out.rows.map((r) => r.label), ["1. Supplier B", "2. Supplier A", "3. Supplier C"]);
  assert.ok(out.csvRows.some((r) => r[0] === "Scores"));
});

test("blank criterion rows and supplier columns are ignored", () => {
  const { input } = toInput(SAMPLE);
  assert.strictEqual(input.criteria.length, 6);
  assert.strictEqual(input.suppliers.length, 3);
  assert.strictEqual(input.suppliers[0].scores.length, 6);
});

test("a criterion in the middle can be skipped and scores still line up", () => {
  const raw = { ...SAMPLE, cn2: "", cw2: "" };
  const { input } = toInput(raw);
  assert.deepStrictEqual(input.criteria.map((c) => c.name), ["Price", "Delivery reliability", "Lead time", "Flexibility", "Payment terms"]);
  assert.deepStrictEqual(input.suppliers[0].scores, [4, 5, 4, 3, 2]);
});

test("missing weight, missing score and one supplier are friendly errors", () => {
  assert.strictEqual(compute({ ...SAMPLE, cw1: "" }).ok, false);
  const missing = compute({ ...SAMPLE, sc_2_3: "" });
  assert.strictEqual(missing.ok, false);
  assert.ok(missing.errors.some((e) => e.includes("Supplier B") && e.includes("Delivery")));
  const one = compute({ ...SAMPLE, sn2: "", sn3: "" });
  assert.strictEqual(one.ok, false);
  assert.strictEqual(compute({ ...SAMPLE, sc_1_1: "9" }).ok, false);
  assert.strictEqual(compute({ ...blank, scale: "5" }).ok, false);
});

test("10-point scale is accepted", () => {
  const out = compute({ ...SAMPLE, scale: "10" });
  assert.ok(out.ok);
  assert.ok(out.highlight.sub.includes("out of 10"));
});

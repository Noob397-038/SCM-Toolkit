import test from "node:test";
import assert from "node:assert";
import { calcEoq } from "../tools/eoq/calc.js";
import { toCsv } from "../js/core/csv.js";
import {
  SAMPLE_INPUTS,
  EMPTY_INPUTS,
  hasAnyInput,
  parseRawInputs,
  rawToHashState,
  hashStateToRaw,
  buildResultsModel,
  buildCsvRows
} from "../tools/eoq/tool.js";

test("hasAnyInput detects empty vs populated forms", () => {
  assert.strictEqual(hasAnyInput(EMPTY_INPUTS), false);
  assert.strictEqual(hasAnyInput({ ...EMPTY_INPUTS, demand: "   " }), false);
  assert.strictEqual(hasAnyInput({ ...EMPTY_INPUTS, demand: "0" }), true);
});

test("parseRawInputs converts strings, blanks, percent rates, and invalid text", () => {
  const parsed = parseRawInputs({
    demand: "12000",
    orderCost: "100",
    holdingCost: "",
    unitCost: "20",
    holdingRatePercent: "25"
  });
  assert.deepStrictEqual(parsed, {
    demand: 12000,
    orderCost: 100,
    holdingCost: null,
    unitCost: 20,
    holdingRate: 0.25
  });

  const zero = parseRawInputs({ ...SAMPLE_INPUTS, demand: "0" });
  assert.strictEqual(zero.demand, 0);

  const bad = parseRawInputs({ ...SAMPLE_INPUTS, demand: "abc", holdingRatePercent: "xyz" });
  assert.ok(Number.isNaN(bad.demand));
  assert.ok(Number.isNaN(bad.holdingRate));
});

test("rawToHashState and hashStateToRaw round trip form values including 0", () => {
  const raw = {
    demand: "0",
    orderCost: "100",
    holdingCost: "6",
    unitCost: "",
    holdingRatePercent: "18.5"
  };
  const encoded = rawToHashState(raw);
  assert.deepStrictEqual(hashStateToRaw(encoded), raw);
});

test("buildResultsModel formats metrics cleanly without currency symbols", () => {
  const out = calcEoq({ demand: 1000, orderCost: 50, holdingCost: 2.5 });
  const model = buildResultsModel(out);
  assert.strictEqual(model.quantityRoundedText, "200 units");
  assert.strictEqual(model.quantityExactText, "Exact value: 200 units");
  assert.strictEqual(model.rows.length, 6);

  const text = JSON.stringify(model);
  assert.ok(!/[$£€]/.test(text));
  assert.ok(model.rows.some((r) => r.label === "Total relevant cost" && r.value === "500 cost"));

  const withUnit = calcEoq({ demand: 1000, orderCost: 50, holdingCost: 2.5, unitCost: 10 });
  const modelWithUnit = buildResultsModel(withUnit);
  assert.strictEqual(modelWithUnit.rows.length, 8);
  assert.ok(modelWithUnit.rows.some((r) => r.label === "Annual purchase cost" && r.value === "10,000 cost"));
  assert.ok(modelWithUnit.rows.some((r) => r.label === "Total annual cost" && r.value === "10,500 cost"));

  assert.strictEqual(buildResultsModel({ ok: false, errors: ["bad"] }), null);
});

test("buildCsvRows includes inputs, results, and working steps and serializes cleanly", () => {
  const out = calcEoq(parseRawInputs(SAMPLE_INPUTS));
  const rows = buildCsvRows(SAMPLE_INPUTS, out);

  assert.deepStrictEqual(rows[0], ["Section", "Item", "Value", "Unit"]);
  assert.ok(rows.some((r) => r[0] === "Inputs" && r[1] === "Annual demand" && r[2] === 12000));
  assert.ok(rows.some((r) => r[0] === "Results" && r[1] === "EOQ (rounded)" && r[2] === 632));
  assert.ok(rows.some((r) => r[0] === "Working" && r[1].includes("Economic order quantity")));

  const csv = toCsv(rows);
  assert.ok(csv.includes("\r\n"));
  assert.ok(csv.includes("EOQ (rounded),632,units"));
});

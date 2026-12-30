import test from "node:test";
import assert from "node:assert";
import { formatNumber, validateSteps, stepsToText } from "../js/core/steps.js";

test("formatNumber handles integers, decimals, trimming, big numbers, negative, and special values", () => {
  assert.strictEqual(formatNumber(537), "537");
  assert.strictEqual(formatNumber(1234.5), "1,234.5");
  assert.strictEqual(formatNumber(1234.50), "1,234.5");
  assert.strictEqual(formatNumber(1234.00), "1,234");
  assert.strictEqual(formatNumber(0.3333), "0.33");
  assert.strictEqual(formatNumber(0.3333, 4), "0.3333");
  assert.strictEqual(formatNumber(12345678.9), "12,345,678.9");
  assert.strictEqual(formatNumber(-1234.5), "-1,234.5");
  assert.strictEqual(formatNumber(-0), "0");
  assert.strictEqual(formatNumber(-0.001, 2), "0");
  assert.strictEqual(formatNumber(NaN), "n/a");
  assert.strictEqual(formatNumber(Infinity), "n/a");
  assert.strictEqual(formatNumber(-Infinity), "n/a");
});

test("validateSteps accepts valid steps", () => {
  const steps = [
    {
      label: "EOQ",
      formula: "Q = sqrt(2 x D x S / H)",
      values: [
        { name: "D", value: 1000, unit: "units/year" },
        { name: "S", value: 50 },
        { name: "H", value: 2.5 }
      ],
      value: 200,
      unit: "units"
    }
  ];
  assert.deepStrictEqual(validateSteps(steps), []);
});

test("validateSteps catches each kind of problem", () => {
  assert.ok(validateSteps("not-an-array").length > 0);

  const missingLabel = validateSteps([
    { label: "", formula: "A = B", values: [], value: 1 }
  ]);
  assert.ok(missingLabel.some((p) => p.toLowerCase().includes("label")));

  const missingFormula = validateSteps([
    { label: "Step", formula: "   ", values: [], value: 1 }
  ]);
  assert.ok(missingFormula.some((p) => p.toLowerCase().includes("formula")));

  const badValues = validateSteps([
    { label: "Step", formula: "A = B", values: "nope", value: 1 }
  ]);
  assert.ok(badValues.some((p) => p.toLowerCase().includes("values")));

  const missingValueName = validateSteps([
    { label: "Step", formula: "A = B", values: [{ name: "", value: 1 }], value: 1 }
  ]);
  assert.ok(missingValueName.some((p) => p.toLowerCase().includes("name")));

  const badValueNum = validateSteps([
    { label: "Step", formula: "A = B", values: [{ name: "x", value: NaN }], value: 1 }
  ]);
  assert.ok(badValueNum.some((p) => p.toLowerCase().includes("finite")));

  const badResult = validateSteps([
    { label: "Step", formula: "A = B", values: [], value: Infinity }
  ]);
  assert.ok(badResult.some((p) => p.toLowerCase().includes("value")));
});

test("stepsToText returns exact expected plain text for a 2-step example", () => {
  const steps = [
    {
      label: "Economic order quantity",
      formula: "Q = sqrt(2 x D x S / H)",
      values: [
        { name: "D", value: 1000, unit: "units/year" },
        { name: "S", value: 50, unit: "cost" },
        { name: "H", value: 2.5, unit: "cost" }
      ],
      value: 200,
      unit: "units"
    },
    {
      label: "Orders per year",
      formula: "N = D / Q",
      values: [
        { name: "D", value: 1000 },
        { name: "Q", value: 200 }
      ],
      value: 5
    }
  ];

  const expected = [
    "1. Economic order quantity",
    "   Q = sqrt(2 x D x S / H)",
    "   D = 1,000 units/year",
    "   S = 50 cost",
    "   H = 2.5 cost",
    "   Result: 200 units",
    "",
    "2. Orders per year",
    "   N = D / Q",
    "   D = 1,000",
    "   Q = 200",
    "   Result: 5"
  ].join("\n");

  assert.strictEqual(stepsToText(steps), expected);
});

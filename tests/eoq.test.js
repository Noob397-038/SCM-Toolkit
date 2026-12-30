import test from "node:test";
import assert from "node:assert";
import {
  DAYS_PER_YEAR,
  resolveHoldingCost,
  validateInputs,
  calcEoq,
  costAtQuantity
} from "../tools/eoq/calc.js";
import { validateSteps } from "../js/core/steps.js";

test("D=1000, S=50, H=2.5 matches hand-checked EOQ results", () => {
  const out = calcEoq({ demand: 1000, orderCost: 50, holdingCost: 2.5 });
  assert.strictEqual(DAYS_PER_YEAR, 365);
  assert.strictEqual(out.ok, true);
  assert.strictEqual(out.result.quantity, 200);
  assert.strictEqual(out.result.quantityRounded, 200);
  assert.strictEqual(out.result.ordersPerYear, 5);
  assert.strictEqual(out.result.daysBetweenOrders, 73);
  assert.strictEqual(out.result.orderingCost, 250);
  assert.strictEqual(out.result.holdingCost, 250);
  assert.strictEqual(out.result.totalRelevantCost, 500);
  assert.strictEqual(out.result.purchaseCost, null);
  assert.strictEqual(out.result.totalCost, null);
  assert.strictEqual(out.steps.length, 6);
  assert.deepStrictEqual(validateSteps(out.steps), []);
  assert.ok(out.steps.some((s) => s.label.includes("365")));
});

test("D=12000, S=100, H=6 gives sqrt(400000) and rounds to 632", () => {
  const out = calcEoq({ demand: 12000, orderCost: 100, holdingCost: 6 });
  assert.strictEqual(out.ok, true);
  assert.ok(Math.abs(out.result.quantity - Math.sqrt(400000)) < 1e-6);
  assert.strictEqual(out.result.quantityRounded, 632);
  assert.deepStrictEqual(validateSteps(out.steps), []);
});

test("resolveHoldingCost derives H from unitCost x holdingRate when holdingCost is missing", () => {
  assert.strictEqual(resolveHoldingCost({ unitCost: 20, holdingRate: 0.25 }), 5);
  assert.strictEqual(resolveHoldingCost({ holdingCost: null, unitCost: 20, holdingRate: 0.25 }), 5);
  assert.strictEqual(resolveHoldingCost({ holdingCost: NaN, unitCost: 20, holdingRate: 0.25 }), 5);
  assert.strictEqual(resolveHoldingCost({ holdingCost: 3, unitCost: 20, holdingRate: 0.25 }), 3);
  assert.strictEqual(resolveHoldingCost({ unitCost: 20 }), null);

  const derived = calcEoq({ demand: 1000, orderCost: 50, unitCost: 20, holdingRate: 0.25 });
  assert.strictEqual(derived.ok, true);
  assert.strictEqual(derived.steps[0].label, "Holding cost per unit per year");
  assert.strictEqual(derived.steps[0].value, 5);
  assert.strictEqual(derived.steps.length, 9);
  assert.deepStrictEqual(validateSteps(derived.steps), []);
});

test("unitCost adds purchase cost and total annual cost", () => {
  const out = calcEoq({ demand: 1000, orderCost: 50, holdingCost: 2.5, unitCost: 10 });
  assert.strictEqual(out.ok, true);
  assert.strictEqual(out.result.purchaseCost, 10000);
  assert.strictEqual(out.result.totalCost, 10500);
  assert.strictEqual(out.steps.length, 8);
  assert.deepStrictEqual(validateSteps(out.steps), []);
});

test("invalid inputs return ok:false with errors and never throw", () => {
  const invalidCases = [
    null,
    {},
    { demand: 0, orderCost: 50, holdingCost: 2.5 },
    { demand: -10, orderCost: 50, holdingCost: 2.5 },
    { demand: NaN, orderCost: 50, holdingCost: 2.5 },
    { demand: "1000", orderCost: 50, holdingCost: 2.5 },
    { demand: 1000, orderCost: 0, holdingCost: 2.5 },
    { demand: 1000, orderCost: 50, holdingCost: -1 },
    { demand: 1000, orderCost: 50, holdingCost: null, unitCost: 10 }
  ];

  for (const input of invalidCases) {
    assert.ok(validateInputs(input).length > 0);
    const out = calcEoq(input);
    assert.strictEqual(out.ok, false);
    assert.ok(Array.isArray(out.errors) && out.errors.length > 0);
  }
});

test("costAtQuantity matches total relevant cost at EOQ and is higher elsewhere", () => {
  const inputs = { demand: 1000, orderCost: 50, holdingCost: 2.5 };
  const atEoq = costAtQuantity(inputs, 200);
  const at100 = costAtQuantity(inputs, 100);
  const at400 = costAtQuantity(inputs, 400);

  assert.strictEqual(atEoq, 500);
  assert.ok(at100 > atEoq);
  assert.ok(at400 > atEoq);
  assert.strictEqual(costAtQuantity(inputs, 0), null);
});

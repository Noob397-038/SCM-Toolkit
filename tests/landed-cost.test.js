import test from "node:test";
import assert from "node:assert";
import { calcLandedCost, validateInputs } from "../tools/landed-cost/calc.js";
import { validateSteps } from "../js/core/steps.js";

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);
const base = { quantity: 1000, unitCost: 10, freight: 1500, insurancePct: 0.5, dutyPct: 10, otherDutyPct: 5, vatPct: 15,
  vatRecoverable: false, clearing: 300, inland: 200, other: 100 };

test("hand-checked example, VAT not recoverable", () => {
  const r = calcLandedCost(base);
  assert.ok(r.ok);
  near(r.result.goods, 10000);
  near(r.result.insurance, 57.5);
  near(r.result.cif, 11557.5);
  near(r.result.duty, 1155.75);
  near(r.result.otherDuty, 577.875);
  near(r.result.vat, 1993.66875);
  near(r.result.handling, 600);
  near(r.result.total, 15884.79375);
  near(r.result.perUnit, 15.88479375);
  near(r.result.upliftPct, 58.8479375);
  assert.deepStrictEqual(validateSteps(r.steps), []);
});

test("recoverable VAT is left out of the landed cost", () => {
  const r = calcLandedCost({ ...base, vatRecoverable: true });
  near(r.result.vatInCost, 0);
  near(r.result.vat, 1993.66875);
  near(r.result.total, 13891.125);
});

test("no extras means landed cost equals goods value", () => {
  const r = calcLandedCost({ quantity: 50, unitCost: 4, freight: 0, insurancePct: 0, dutyPct: 0, otherDutyPct: 0, vatPct: 0,
    vatRecoverable: false, clearing: 0, inland: 0, other: 0 });
  near(r.result.total, 200);
  near(r.result.perUnit, 4);
  near(r.result.upliftPct, 0);
});

test("duty is charged on CIF, not on goods alone", () => {
  const r = calcLandedCost({ ...base, insurancePct: 0, otherDutyPct: 0, vatPct: 0, clearing: 0, inland: 0, other: 0 });
  near(r.result.cif, 11500);
  near(r.result.duty, 1150);
});

test("step values match the result fields", () => {
  const r = calcLandedCost(base);
  const byLabel = Object.fromEntries(r.steps.map((s) => [s.label, s.value]));
  near(byLabel["Total landed cost"], r.result.total);
  near(byLabel["Landed cost per unit"], r.result.perUnit);
  near(byLabel["CIF value (goods + freight + insurance)"], r.result.cif);
});

test("invalid inputs return friendly errors and never throw", () => {
  for (const bad of [{ ...base, quantity: 0 }, { ...base, unitCost: -1 }, { ...base, freight: -5 }, { ...base, dutyPct: NaN },
    { ...base, vatPct: "15" }, null, undefined, {}]) {
    const r = calcLandedCost(bad);
    assert.strictEqual(r.ok, false);
    assert.ok(r.errors.length > 0);
  }
  assert.deepStrictEqual(validateInputs(base), []);
});

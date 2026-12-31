import test from "node:test";
import assert from "node:assert";
import { compare, DEFAULT_LINE, DEFAULT_RATES } from "../tools/freight-planner/calc.js";
import { buildFreightSteps } from "../tools/freight-planner/steps.js";
import { validateSteps } from "../js/core/steps.js";

test("each step value equals the calc output", () => {
  const sets = [[DEFAULT_LINE], [{ ...DEFAULT_LINE, cartons: 20, kg: 200 }], [DEFAULT_LINE, { ...DEFAULT_LINE, cartons: 40, l: 100 }]];
  for (const lines of sets) for (const value of [0, 40000]) {
    const c = compare(lines, DEFAULT_RATES, value), steps = buildFreightSteps(lines, DEFAULT_RATES, value);
    const expected = [c.totals.cartons, c.totals.cbm, c.totals.kg, c.air.chargeableKg, c.air.cost, c.lcl.cost, c.fcl.cost];
    if (value > 0) expected.push(...c.rows.map((r) => r.finance));
    assert.deepStrictEqual(steps.map((s) => s.value), expected);
    assert.deepStrictEqual(validateSteps(steps), []);
  }
});

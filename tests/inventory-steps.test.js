import test from "node:test";
import assert from "node:assert";
import { planItem } from "../tools/inventory-planner/calc.js";
import { buildInventorySteps } from "../tools/inventory-planner/steps.js";
import { validateSteps } from "../js/core/steps.js";

const base = { annualDemand: 12000, orderCost: 60, unitCost: 25, holdingMode: "rate", holdingRate: 20,
  leadTimeDays: 14, leadTimeStdDays: 0, demandStdDaily: 6, serviceLevel: 95, workingDays: 365, currentQty: "" };

test("each step value equals the planItem field", () => {
  for (const o of [{}, { holdingMode: "amount", holdingAmount: 7 }, { annualDemand: 500, leadTimeStdDays: 2, serviceLevel: 99 }]) {
    const p = { ...base, ...o }, r = planItem(p), steps = buildInventorySteps(p, r);
    const expected = [r.eoq, r.ordersPerYear, r.safetyStock, r.rop, r.costs.ordering, r.costs.holding, r.costs.total];
    if (p.holdingMode !== "amount") expected.unshift(r.holding);
    assert.deepStrictEqual(steps.map((s) => s.value), expected);
    assert.deepStrictEqual(validateSteps(steps), []);
  }
});

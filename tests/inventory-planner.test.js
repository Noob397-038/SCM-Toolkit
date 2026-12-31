import test from "node:test";
import assert from "node:assert/strict";
import { zForService, cdf, pdf, normalLoss, eoq, planItem, costCurve, sawtooth, priceBreaks, parseItems, abcAnalysis, validateItem, annualCosts } from "../tools/inventory-planner/calc.js";

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

const base = {
  annualDemand: 12000, orderCost: 60, unitCost: 25, holdingMode: "rate", holdingRate: 20, holdingAmount: 0,
  leadTimeDays: 14, leadTimeStdDays: 0, demandStdDaily: 6, serviceLevel: 95, workingDays: 365, currentQty: "",
};

test("normal distribution helpers match published values", () => {
  near(zForService(0.5), 0, 1e-9);
  near(zForService(0.95), 1.6448536, 1e-6);
  near(zForService(0.99), 2.3263479, 1e-6);
  near(zForService(0.9), 1.2815516, 1e-6);
  near(zForService(0.01), -2.3263479, 1e-6);
  near(cdf(1.96), 0.9750021, 1e-6);
  near(cdf(-1), 0.1586553, 1e-6);
  near(pdf(0), 0.3989423, 1e-7);
  near(normalLoss(0), 0.3989423, 1e-7);
  near(normalLoss(1), 0.0833155, 1e-6);
  assert.throws(() => zForService(1));
  assert.throws(() => zForService(0));
});

test("EOQ matches the textbook formula", () => {
  near(eoq(1000, 10, 2.5), Math.sqrt(8000), 1e-9);          // 89.44
  near(eoq(12000, 60, 5), 536.656, 1e-3);
});

test("planItem: EOQ, safety stock, reorder point and costs", () => {
  const r = planItem(base);
  near(r.holding, 5);
  near(r.eoq, 536.6563, 1e-3);
  near(r.dailyDemand, 12000 / 365, 1e-9);
  near(r.z, 1.6448536, 1e-6);
  near(r.sigmaLT, 6 * Math.sqrt(14), 1e-9);
  near(r.safetyStock, 1.6448536 * 6 * Math.sqrt(14), 1e-4);
  near(r.rop, 14 * 12000 / 365 + r.safetyStock, 1e-6);
  near(r.ordersPerYear, 12000 / r.eoq, 1e-9);
  near(r.cycleDays, 365 * r.eoq / 12000, 1e-9);
  near(r.costs.purchase, 300000);
  // at the EOQ, ordering cost equals cycle-stock holding cost
  near(r.costs.ordering, (r.eoq / 2) * r.holding, 1e-6);
  near(r.costs.total, r.costs.ordering + r.costs.holding + r.costs.purchase, 1e-9);
});

test("lead time variation adds to safety stock", () => {
  const a = planItem(base), b = planItem({ ...base, leadTimeStdDays: 3 });
  assert.ok(b.safetyStock > a.safetyStock);
  const d = 12000 / 365;
  near(b.sigmaLT, Math.sqrt(14 * 36 + d * d * 9), 1e-9);
});

test("holding as a fixed amount", () => {
  const r = planItem({ ...base, holdingMode: "amount", holdingAmount: 4 });
  near(r.holding, 4);
  near(r.eoq, eoq(12000, 60, 4), 1e-9);
});

test("total cost is lowest at the EOQ (check by search)", () => {
  const r = planItem(base);
  const f = Q => { const c = annualCosts(Q, base, r.holding, r.safetyStock); return c.ordering + c.holding; };
  for (const k of [0.5, 0.8, 0.95, 1.05, 1.3, 2]) assert.ok(f(r.eoq * k) > f(r.eoq));
});

test("the cost of a non-optimal current quantity is reported", () => {
  const r = planItem({ ...base, currentQty: 2000 });
  assert.ok(r.current.extra > 0);
  near(r.current.extraPct, r.current.extra / r.costs.total * 100, 1e-9);
  assert.equal(planItem(base).current, undefined);
});

test("fill rate rises with the service level", () => {
  const lo = planItem({ ...base, serviceLevel: 80 }), hi = planItem({ ...base, serviceLevel: 99 });
  assert.ok(hi.fillRate > lo.fillRate && hi.fillRate <= 1);
  assert.ok(hi.stockoutsPerYear < lo.stockoutsPerYear);
});

test("overlapping orders are flagged when lead-time demand exceeds Q", () => {
  assert.equal(planItem(base).overlappingOrders, false);
  assert.equal(planItem({ ...base, leadTimeDays: 60 }).overlappingOrders, true);
});

test("costCurve has its minimum near the EOQ", () => {
  const r = planItem(base), pts = costCurve(base, r, 200);
  const min = pts.reduce((a, b) => (b.total < a.total ? b : a));
  near(min.Q, r.eoq, r.eoq * 0.03);
});

test("sawtooth swings between Q + SS and SS", () => {
  const r = planItem(base), s = sawtooth(r, r.eoq, 3);
  near(s.points[0].y, r.eoq + r.safetyStock, 1e-9);
  near(s.points[1].y, r.safetyStock, 1e-9);
  near(s.cycleDays, r.cycleDays, 1e-9);
  assert.equal(s.points.length, 6);
  assert.ok(s.orderTimes.length >= 2);
});

test("price breaks pick the cheapest feasible tier (verified by brute force)", () => {
  const p = { annualDemand: 10000, orderCost: 100, holdingMode: "rate", holdingRate: 20, holdingAmount: 0 };
  const tiers = [{ minQty: 1, unitCost: 10 }, { minQty: 1000, unitCost: 9.5 }, { minQty: 3000, unitCost: 9.2 }];
  const r = priceBreaks(p, tiers);
  let bestQ = 1, bestTC = Infinity;
  for (let Q = 1; Q <= 8000; Q++) {
    const c = Q >= 3000 ? 9.2 : Q >= 1000 ? 9.5 : 10;
    const tc = (10000 / Q) * 100 + (Q / 2) * 0.2 * c + 10000 * c;
    if (tc < bestTC) { bestTC = tc; bestQ = Q; }
  }
  const win = r.rows[r.best];
  near(win.total, bestTC, bestTC * 1e-4);
  near(win.qty, bestQ, 2);
  assert.equal(r.rows.filter(x => x.best).length, 1);
  assert.ok(r.rows.every(x => x.vsBest >= 0));
});

test("price break quantity is clamped into its tier", () => {
  const p = { annualDemand: 10000, orderCost: 100, holdingMode: "rate", holdingRate: 20, holdingAmount: 0 };
  const r = priceBreaks(p, [{ minQty: 1, unitCost: 10 }, { minQty: 5000, unitCost: 9 }]);
  assert.equal(r.rows[1].qty, 5000);                       // raw EOQ is about 1054, so the tier minimum applies
  assert.ok(r.rows[0].qty <= 4999);
});

test("parseItems reads commas, semicolons, tabs, headers and reports bad lines", () => {
  const r = parseItems("item,demand,cost\nBolt,1000,0.5\n\"Nut\";2,000;1\nWasher\t500\t2\nBad,x,1\nshort,1");
  assert.equal(r.items.length, 3);                         // Bolt, Nut (2,000 read as 2000) and Washer
  assert.equal(r.items[1].annualDemand, 2000);
  assert.equal(r.errors.length, 2);
});

test("parseItems accepts thousands separators", () => {
  const r = parseItems("A;1,200;3.5");
  assert.equal(r.items[0].annualDemand, 1200);
  assert.equal(r.items[0].unitCost, 3.5);
});

test("ABC classes follow cumulative value", () => {
  const items = [
    { name: "a", annualDemand: 100, unitCost: 50 },   // 5000
    { name: "b", annualDemand: 100, unitCost: 30 },   // 3000
    { name: "c", annualDemand: 100, unitCost: 10 },   // 1000
    { name: "d", annualDemand: 100, unitCost: 5 },    // 500
    { name: "e", annualDemand: 100, unitCost: 5 },    // 500
  ];
  const r = abcAnalysis(items);
  near(r.total, 10000);
  assert.deepEqual(r.rows.map(x => x.class), ["A", "A", "B", "B", "C"]);   // cumulative value before each item: 0, 50, 80, 90, 95 percent
  near(r.rows[4].cumulative, 100, 1e-9);
  near(r.summary.A.valuePct, 80, 1e-9);
  assert.equal(r.summary.C.count, 1);
  assert.equal(r.summary.A.count + r.summary.B.count + r.summary.C.count, 5);
});

test("ABC with a single dominant item still gives it class A", () => {
  const r = abcAnalysis([{ name: "x", annualDemand: 1, unitCost: 1000 }, { name: "y", annualDemand: 1, unitCost: 1 }]);
  assert.equal(r.rows[0].class, "A");
});

test("validateItem reports plain-language problems", () => {
  assert.deepEqual(validateItem(base), []);
  assert.ok(validateItem({ ...base, annualDemand: 0 }).length > 0);
  assert.ok(validateItem({ ...base, serviceLevel: 100 }).length > 0);
  assert.ok(validateItem({ ...base, holdingMode: "rate", unitCost: 0 }).length > 0);
  assert.deepEqual(validateItem({ ...base, holdingMode: "amount", holdingAmount: 4, unitCost: 0 }), []);
});

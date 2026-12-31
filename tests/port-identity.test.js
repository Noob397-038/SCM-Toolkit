// Temporary: delete this file together with reference/.
import test from "node:test";
import assert from "node:assert";
import * as ri from "../reference/inventory-planner/js/calc.js";
import * as pi from "../tools/inventory-planner/calc.js";
import * as rf from "../reference/freight-planner/js/calc.js";
import * as pf from "../tools/freight-planner/calc.js";

const j = (v) => JSON.parse(JSON.stringify(v ?? null));
const same = (a, b, name, ...args) => assert.deepStrictEqual(j(b[name](...args)), j(a[name](...args)), name);
const base = { annualDemand: 12000, orderCost: 60, unitCost: 25, holdingMode: "rate", holdingRate: 20, holdingAmount: 5,
  leadTimeDays: 14, leadTimeStdDays: 0, demandStdDaily: 6, serviceLevel: 95, workingDays: 365, currentQty: "" };
const items = [{}, { holdingMode: "amount" }, { serviceLevel: 50 }, { serviceLevel: 99.9 }, { leadTimeStdDays: 3 },
  { currentQty: 1000 }, { annualDemand: 12, orderCost: 5 }, { annualDemand: 5000000, currentQty: 200, workingDays: 250 }, { annualDemand: -1 }]
  .map((o) => ({ ...base, ...o }));

test("inventory exports are identical", () => {
  assert.deepStrictEqual(Object.keys(pi).sort(), Object.keys(ri).sort());
  for (const z of [-3, -1, 0, 0.5, 1.645, 3]) for (const n of ["pdf", "cdf", "normalLoss"]) same(ri, pi, n, z);
  for (const s of [0.5, 0.9, 0.95, 0.99, 0.999]) same(ri, pi, "zForService", s);
  const tiers = [[{ minQty: 1, unitCost: 25 }, { minQty: 1000, unitCost: 24 }], [{ minQty: 1, unitCost: 25 }],
    [{ minQty: 1, unitCost: 25 }, { minQty: 500, unitCost: 20 }, { minQty: 5000, unitCost: 12 }]];
  for (const p of items) {
    same(ri, pi, "validateItem", p);
    if (ri.validateItem(p).length) continue;
    same(ri, pi, "holdingPerUnit", p);
    const h = ri.holdingPerUnit(p);
    same(ri, pi, "eoq", p.annualDemand, p.orderCost, h);
    same(ri, pi, "annualCosts", 500, p, h, 40);
    same(ri, pi, "planItem", p);
    const plan = ri.planItem(p);
    same(ri, pi, "costCurve", p, plan, 70);
    same(ri, pi, "sawtooth", plan);
    for (const t of tiers) same(ri, pi, "priceBreaks", p, t);
  }
  for (const text of ["name,demand,cost\nA,100,5\nB,2000,1.5", "bad line\nC,,3\nD,10,2", "E\t50\t9\nF,-1,2", ""]) {
    same(ri, pi, "parseItems", text);
  }
  const list = [["A", 100, 5], ["B", 2000, 1.5], ["C", 30, 90], ["D", 5, 2]].map(([name, demand, unitCost]) => ({ name, demand, unitCost }));
  for (const [a, b] of [[80, 95], [70, 90], [50, 99]]) same(ri, pi, "abcAnalysis", list, a, b);
});

test("freight exports are identical", () => {
  assert.deepStrictEqual(Object.keys(pf).sort(), Object.keys(rf).sort());
  for (const k of ["CONTAINERS", "CONTAINER_IDS", "DEFAULT_RATES", "DEFAULT_LINE", "INCOTERMS", "INCOTERM_LEGS"]) {
    assert.deepStrictEqual(j(pf[k]), j(rf[k]), k);
  }
  const d = rf.DEFAULT_LINE, r = rf.DEFAULT_RATES;
  const sets = [[d], [d, { ...d, cartons: 50, l: 30 }], [{ ...d, kg: 900 }], [{ ...d, l: 120, w: 100, h: 100, kg: 2 }],
    [{ ...d, l: 1300 }], [{ ...d, cartons: -1 }], [{ ...d, cartons: 1, kg: 1 }], [{ ...d, cartons: 6000 }], []];
  const rates = [r, { ...r, airRate: r.airRate * 2, packEff: 70, lclMin: 5 }];
  for (const lines of sets) for (const rate of rates) {
    same(rf, pf, "validate", lines, rate);
    if (rf.validate(lines, rate).length) continue;
    same(rf, pf, "oversize", lines);
    same(rf, pf, "totals", lines);
    const t = rf.totals(lines), air = rf.airQuote(t, rate);
    same(rf, pf, "airQuote", t, rate);
    same(rf, pf, "lclQuote", t, rate);
    for (const id of rf.CONTAINER_IDS) same(rf, pf, "fclSingle", t, rate, id);
    same(rf, pf, "fclMix", t, rate);
    for (const m of ["air", "lcl", "fcl"]) same(rf, pf, "co2", m, t, rate, air);
    for (const v of [0, 50000]) {
      same(rf, pf, "transitFinance", v, 30, rate.financeRate);
      same(rf, pf, "compare", lines, rate, v);
    }
  }
});

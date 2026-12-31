import test from "node:test";
import assert from "node:assert/strict";
import { CONTAINERS, CONTAINER_IDS, DEFAULT_RATES as R, DEFAULT_LINE, validate, oversize, totals, airQuote, lclQuote, fclSingle, fclMix, co2, transitFinance, compare, INCOTERMS, INCOTERM_LEGS } from "../tools/freight-planner/calc.js";

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);
const line = o => ({ ...DEFAULT_LINE, ...o });

test("totals add up several lines", () => {
  const t = totals([line({ cartons: 100, l: 50, w: 40, h: 30, kg: 10, units: 12 }), line({ cartons: 50, l: 100, w: 50, h: 40, kg: 30, units: 1 })]);
  assert.equal(t.cartons, 150);
  near(t.cbm, 100 * 0.06 + 50 * 0.2);
  near(t.kg, 1000 + 1500);
  assert.equal(t.units, 1200 + 50);
});

test("default cargo matches hand calculation", () => {
  const t = totals([DEFAULT_LINE]);
  near(t.cbm, 76.8); near(t.kg, 14400); assert.equal(t.units, 19200);
});

test("air is charged on the greater of actual and volumetric weight", () => {
  const heavy = airQuote({ cbm: 10, kg: 5000 }, R);           // volumetric 1670 < 5000
  near(heavy.chargeableKg, 5000); assert.equal(heavy.basis, "weight"); near(heavy.cost, 5000 * 4.5);
  const bulky = airQuote({ cbm: 10, kg: 500 }, R);            // volumetric 1670 > 500
  near(bulky.chargeableKg, 1670); assert.equal(bulky.basis, "volume"); near(bulky.cost, 1670 * 4.5);
});

test("LCL uses the greater of CBM and tonnes, with a minimum", () => {
  near(lclQuote({ cbm: 5, kg: 2000 }, R).cost, 5 * 65);                    // volume wins
  const w = lclQuote({ cbm: 2, kg: 6000 }, R); near(w.chargeable, 6); assert.equal(w.basis, "weight"); near(w.cost, 6 * 65);
  const m = lclQuote({ cbm: 0.3, kg: 100 }, R); near(m.chargeable, 1); assert.equal(m.basis, "minimum"); near(m.cost, 65);
});

test("FCL container count is set by volume or by weight, whichever needs more", () => {
  // 100 CBM at 85 % of 67 = 56.95 usable per 40 ft -> 2 containers; weight 10 t is fine
  const a = fclSingle({ cbm: 100, kg: 10000, cartons: 1000 }, R, "c40");
  assert.equal(a.n, 2); assert.equal(a.limit, "volume");
  // dense cargo: 10 CBM but 60 t -> 3 x 40 ft by weight (26.5 t payload each)
  const b = fclSingle({ cbm: 10, kg: 60000, cartons: 1000 }, R, "c40");
  assert.equal(b.n, 3); assert.equal(b.limit, "weight"); near(b.cost, 3 * 2600);
});

test("exactly full container does not round up", () => {
  const usable = 33 * 0.85;
  const r = fclSingle({ cbm: usable, kg: 1000, cartons: 100 }, R, "c20");
  assert.equal(r.n, 1);
});

test("spare cartons never go negative and respect both limits", () => {
  const t = totals([DEFAULT_LINE]);
  const s = fclSingle(t, R, "c20");                    // 3 x 20 ft
  const volRoom = (3 * 33 * 0.85 - t.cbm) / 0.096, kgRoom = (3 * 28000 - t.kg) / 18;
  assert.equal(s.spareCartons, Math.floor(Math.min(volRoom, kgRoom)));
  assert.ok(fclSingle({ cbm: 28.05, kg: 100, cartons: 10 }, R, "c20").spareCartons >= 0);
});

test("mix is never dearer than the best single container type", () => {
  const t = totals([DEFAULT_LINE]);
  const best = Math.min(...CONTAINER_IDS.map(id => fclSingle(t, R, id).cost));
  const m = fclMix(t, R);
  assert.ok(m.cost <= best);
  assert.equal(m.cost, 4100);                          // 1 x 40 ft + 1 x 20 ft for this cargo
  assert.equal(m.c20, 1); assert.equal(m.c40, 1); assert.equal(m.c40hc, 0);
});

test("mix result really holds the cargo and is optimal (checked by brute force)", () => {
  const cases = [
    { cbm: 76.8, kg: 14400, cartons: 800 }, { cbm: 20, kg: 9000, cartons: 200 }, { cbm: 150, kg: 30000, cartons: 1500 },
    { cbm: 40, kg: 70000, cartons: 400 }, { cbm: 5, kg: 500, cartons: 50 },
  ];
  for (const t of cases) {
    const m = fclMix(t, R);
    assert.ok(m.vol >= t.cbm - 1e-9 && m.kg >= t.kg - 1e-9, "mix must hold the cargo");
    let best = Infinity;
    for (let a = 0; a <= 8; a++) for (let b = 0; b <= 8; b++) for (let c = 0; c <= 8; c++) {
      if (!(a + b + c)) continue;
      const vol = (a * 33 + b * 67 + c * 76) * 0.85, kg = a * 28000 + b * 26500 + c * 26000;
      if (vol >= t.cbm && kg >= t.kg) best = Math.min(best, a * 1500 + b * 2600 + c * 2750);
    }
    near(m.cost, best);
  }
});

test("a different price list changes the best mix", () => {
  const rates = { ...R, c20: 1000, c40: 4000, c40hc: 4500 };       // 20 ft is far cheaper per CBM
  const m = fclMix({ cbm: 60, kg: 10000, cartons: 600 }, rates);
  assert.equal(m.c40 + m.c40hc, 0); assert.equal(m.c20, 3);
});

test("oversize cartons are flagged, turned any way", () => {
  assert.equal(oversize([line({ l: 60, w: 40, h: 40 })]).length, 0);
  assert.ok(oversize([line({ l: 700, w: 40, h: 40 })]).length > 0);
  assert.equal(oversize([line({ l: 40, w: 230, h: 40 })]).length, 0);          // 230 fits the 235 width
  assert.ok(oversize([line({ l: 250, w: 250, h: 250 })]).length === 3);
});

test("transit finance and CO2", () => {
  near(transitFinance(60000, 30, 12), 60000 * 0.12 * 30 / 365);
  assert.equal(transitFinance(0, 30, 12), 0);
  const t = { kg: 10000 }, air = { chargeableKg: 12000 };
  near(co2("air", t, R, air), 12 * 8000 * 0.6);
  near(co2("fcl", t, R), 10 * 8000 * 1.3 * 0.016);
});

test("compare picks cheapest, fastest and greenest, and reports ties", () => {
  const c = compare([DEFAULT_LINE], R, 60000);
  assert.deepEqual(c.fastest, ["air"]);
  assert.deepEqual(c.cheapest, ["fcl"]);                // 4100 freight + finance beats LCL 4992
  assert.deepEqual(c.greenest.sort(), ["fcl", "lcl"]);  // both sea modes carry the same weight the same distance
  assert.equal(c.rows.length, 3);
  for (const x of c.rows) near(x.total, x.freight + x.finance);
  near(c.rows[0].perKg, 64800 / 14400);
  near(c.rows[0].perUnit, 64800 / 19200);
});

test("financing can change which mode is cheapest", () => {
  // small valuable shipment: air is dearer in freight but saves a lot of interest
  const lines = [line({ cartons: 10, l: 40, w: 30, h: 30, kg: 5, units: 1 })];
  const cheap = compare(lines, R, 0);
  assert.ok(!cheap.cheapest.includes("air"));
  const dear = compare(lines, { ...R, financeRate: 40 }, 5_000_000);
  assert.deepEqual(dear.cheapest, ["air"]);
});

test("LCL breakeven is the CBM where a 20 ft container costs the same", () => {
  near(compare([DEFAULT_LINE], R).lclBreakeven, 1500 / 65);
});

test("validate gives plain messages", () => {
  assert.deepEqual(validate([DEFAULT_LINE], R), []);
  assert.ok(validate([], R).length);
  assert.ok(validate([line({ cartons: 0 })], R).length);
  assert.ok(validate([line({ l: -1 })], R).length);
  assert.ok(validate([DEFAULT_LINE], { ...R, packEff: 120 }).length);
  assert.ok(validate([DEFAULT_LINE], { ...R, airVolFactor: 0 }).length);
  assert.ok(validate([DEFAULT_LINE], { ...R, financeRate: NaN }).length);
  assert.ok(validate([DEFAULT_LINE], { ...R, c40: -5 }).length);
  assert.ok(validate([DEFAULT_LINE], { ...R, distance: NaN }).length);
});

test("incoterm table is complete and consistent", () => {
  for (const t of INCOTERMS) assert.equal(t.legs.length, INCOTERM_LEGS.length, t.code);
  const get = c => INCOTERMS.find(t => t.code === c).legs;
  assert.ok(get("EXW").every(x => x === "B" || x === "-"));
  assert.ok(get("DDP").every(x => x === "S" || x === "-"));
  assert.equal(get("CIF")[4], "S");                    // only CIF (and CIP) puts insurance on the seller
  assert.equal(get("DAP")[6], "B");                    // import clearance with the buyer under DAP
  assert.equal(get("DDP")[6], "S");
  // costs move to the seller step by step: count of seller legs never falls from EXW to DDP
  const order = ["EXW", "FCA", "FOB", "CIF", "DAP", "DDP"].map(c => get(c).filter(x => x === "S").length);
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
});

test("containers match the specification used on the portfolio", () => {
  assert.equal(CONTAINERS.c20.volume, 33); assert.equal(CONTAINERS.c40.payload, 26500); assert.equal(CONTAINERS.c40hc.volume, 76);
});

import test from "node:test";
import assert from "node:assert";
import { scoreSuppliers, validateInput } from "../tools/supplier-scorecard/calc.js";
import { validateSteps } from "../js/core/steps.js";

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);

const simple = {
  scaleMax: 5,
  criteria: [{ name: "Price", weight: 50 }, { name: "Quality", weight: 30 }, { name: "Delivery", weight: 20 }],
  suppliers: [{ name: "A", scores: [4, 3, 5] }, { name: "B", scores: [5, 2, 3] }]
};

test("hand-checked weighted scores: A 3.9, B 3.7", () => {
  const r = scoreSuppliers(simple);
  assert.ok(r.ok);
  near(r.result.suppliers[0].weighted, 3.9);
  near(r.result.suppliers[1].weighted, 3.7);
  near(r.result.winner.percent, 78);
  assert.strictEqual(r.result.winner.name, "A");
  near(r.result.margin, 0.2);
  assert.deepStrictEqual(validateSteps(r.steps), []);
});

test("weights are relative: 5, 3, 2 gives the same scores as 50, 30, 20", () => {
  const scaled = { ...simple, criteria: simple.criteria.map((c) => ({ ...c, weight: c.weight / 10 })) };
  near(scoreSuppliers(scaled).result.winner.weighted, 3.9);
});

test("six-criteria example used as the sample data", () => {
  const r = scoreSuppliers({
    scaleMax: 5,
    criteria: [["Price", 30], ["Quality", 25], ["Delivery reliability", 20], ["Lead time", 10], ["Flexibility", 5], ["Payment terms", 10]].map(([name, weight]) => ({ name, weight })),
    suppliers: [{ name: "A", scores: [4, 3, 5, 4, 3, 2] }, { name: "B", scores: [3, 5, 4, 3, 4, 4] }, { name: "C", scores: [5, 2, 3, 5, 2, 3] }]
  });
  assert.deepStrictEqual(r.result.ranked.map((s) => s.name), ["B", "A", "C"]);
  near(r.result.suppliers[0].weighted, 3.7);
  near(r.result.suppliers[1].weighted, 3.85);
  near(r.result.suppliers[2].weighted, 3.5);
  near(r.result.margin, 0.15);
});

test("ties share a rank and are flagged", () => {
  const r = scoreSuppliers({ ...simple, suppliers: [{ name: "A", scores: [4, 4, 4] }, { name: "B", scores: [4, 4, 4] }, { name: "C", scores: [1, 1, 1] }] });
  assert.deepStrictEqual(r.result.ranked.map((s) => s.rank), [1, 1, 3]);
  assert.strictEqual(r.result.tied, true);
  near(r.result.margin, 0);
});

test("best supplier per criterion lists every supplier on a tie", () => {
  const r = scoreSuppliers({ ...simple, suppliers: [{ name: "A", scores: [4, 3, 5] }, { name: "B", scores: [4, 2, 3] }] });
  assert.deepStrictEqual(r.result.bestPerCriterion[0].suppliers, ["A", "B"]);
  assert.deepStrictEqual(r.result.bestPerCriterion[2].suppliers, ["A"]);
});

test("invalid inputs give friendly errors", () => {
  const bad = [
    { ...simple, suppliers: [simple.suppliers[0]] },
    { ...simple, criteria: [] },
    { ...simple, criteria: [{ name: "Price", weight: 0 }] },
    { ...simple, suppliers: [{ name: "A", scores: [4, 3, 6] }, simple.suppliers[1]] },
    { ...simple, suppliers: [{ name: "A", scores: [4, 3] }, simple.suppliers[1]] },
    { ...simple, suppliers: [{ name: "A", scores: [4, 3, 5] }, { name: "A", scores: [1, 1, 1] }] },
    { ...simple, scaleMax: 0 },
    null
  ];
  for (const input of bad) {
    const r = scoreSuppliers(input);
    assert.strictEqual(r.ok, false);
    assert.ok(r.errors.length > 0);
  }
  assert.deepStrictEqual(validateInput(simple), []);
});

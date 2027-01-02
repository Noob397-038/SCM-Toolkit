import test from "node:test";
import assert from "node:assert";
import { parseSeries, validateParams, naive, movingAverage, exponentialSmoothing, holt, errorMeasures, compareMethods, buildSteps } from "../tools/forecast/calc.js";
import { validateSteps } from "../js/core/steps.js";

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);
const line = [10, 12, 14, 16, 18, 20];
const params = { periods: 3, alpha: 0.5, beta: 0.5, horizon: 3 };

test("parseSeries reads mixed separators and rejects bad input", () => {
  assert.deepStrictEqual(parseSeries("10, 12;14\n16 18").values, [10, 12, 14, 16, 18]);
  assert.strictEqual(parseSeries("10 12 x 14").errors.length, 1);
  assert.ok(parseSeries("1 2").errors[0].includes("at least"));
  assert.ok(parseSeries("1 2 3 -4").errors[0].includes("negative"));
  assert.ok(parseSeries(Array(121).fill("5").join(" ")).errors.some((e) => e.includes("at most")));
  assert.ok(parseSeries("").errors.length > 0);
});

test("naive forecasts the previous period", () => {
  const r = naive(line);
  assert.deepStrictEqual(r.forecasts, [null, 10, 12, 14, 16, 18]);
  assert.strictEqual(r.next(), 20);
});

test("moving average hand check", () => {
  const r = movingAverage(line, 3);
  assert.deepStrictEqual(r.forecasts, [null, null, null, 12, 14, 16]);
  near(r.next(), 18);
});

test("exponential smoothing hand check (alpha 0.5 on 10, 12, 14)", () => {
  const r = exponentialSmoothing([10, 12, 14], 0.5);
  assert.deepStrictEqual(r.forecasts, [null, 10, 11]);
  near(r.next(), 12.5);
});

test("holt is exact on a straight line and projects the trend", () => {
  const r = holt(line, 0.5, 0.5);
  assert.deepStrictEqual(r.forecasts, [null, null, 14, 16, 18, 20]);
  near(r.next(1), 22);
  near(r.next(3), 26);
});

test("error measures hand check", () => {
  const m = errorMeasures([10, 20, 30], [null, 10, 40]);
  assert.strictEqual(m.count, 2);
  near(m.mad, 10);
  near(m.mse, 100);
  near(m.rmse, 10);
  near(m.mape, ((10 / 20 + 10 / 30) / 2) * 100);
  near(m.bias, 0);
  near(m.trackingSignal, 0);
  assert.strictEqual(errorMeasures([1, 2], [null, null]), null);
});

test("mape skips periods where actual is zero", () => {
  const m = errorMeasures([0, 10], [5, 5]);
  near(m.mape, 50);
});

test("compareMethods judges every method on the same periods and picks the lowest MAD", () => {
  const cmp = compareMethods(line, params);
  assert.strictEqual(cmp.commonStart, 3);
  assert.strictEqual(cmp.evaluated, 3);
  assert.strictEqual(cmp.best.id, "holt");
  near(cmp.best.measures.mad, 0);
  near(cmp.best.future[0], 22);
  const naiveM = cmp.methods.find((m) => m.id === "naive").measures;
  assert.strictEqual(naiveM.count, 3);
  near(naiveM.mad, 2);
  assert.strictEqual(cmp.methods.find((m) => m.id === "holt").future.length, 3);
});

test("flat demand: all methods agree and the forecast is the level", () => {
  const cmp = compareMethods([50, 50, 50, 50, 50, 50], params);
  for (const m of cmp.methods) {
    near(m.future[0], 50);
    near(m.measures.mad, 0);
  }
});

test("buildSteps gives valid steps for each possible best method", () => {
  for (const y of [line, [10, 30, 10, 30, 10, 30, 10, 30], [5, 5, 6, 5, 5, 6, 5, 5]]) {
    const cmp = compareMethods(y, params);
    const steps = buildSteps(y, params, cmp);
    assert.deepStrictEqual(validateSteps(steps), []);
    near(steps[0].value, cmp.best.future[0]);
    near(steps[1].value, cmp.best.measures.mad);
  }
});

test("validateParams catches bad settings", () => {
  assert.deepStrictEqual(validateParams(params, 6), []);
  assert.ok(validateParams({ ...params, periods: 6 }, 6).length > 0);
  assert.ok(validateParams({ ...params, alpha: 0 }, 6).length > 0);
  assert.ok(validateParams({ ...params, beta: 1.5 }, 6).length > 0);
  assert.ok(validateParams({ ...params, horizon: 0 }, 6).length > 0);
  assert.ok(validateParams({ ...params, periods: 2.5 }, 6).length > 0);
});

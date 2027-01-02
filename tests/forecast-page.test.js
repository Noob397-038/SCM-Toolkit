import test from "node:test";
import assert from "node:assert";
import { compute, toParams, buildChartModel, SAMPLE, NAMES } from "../tools/forecast/tool.js";
import { compareMethods } from "../tools/forecast/calc.js";

const blank = Object.fromEntries(NAMES.map((n) => [n, ""]));

test("sample data produces a forecast, a best method and a CSV", () => {
  const out = compute(SAMPLE);
  assert.ok(out.ok);
  assert.ok(out.highlight.label.includes("next period"));
  assert.ok(Number.isFinite(Number(out.highlight.value.replace(/,/g, ""))));
  assert.strictEqual(out.rows.filter((r) => r.label.startsWith("Forecast, period")).length, 3);
  assert.ok(out.csvRows.some((r) => r[0] === "Method comparison"));
  assert.ok(out.csvRows.some((r) => r[0] === "Best method"));
  assert.ok(out.steps.length >= 3);
});

test("blank settings use the defaults", () => {
  assert.deepStrictEqual(toParams(blank), { periods: 3, horizon: 3, alpha: 0.3, beta: 0.1 });
  const out = compute({ ...blank, series: "10 12 14 16 18 20" });
  assert.ok(out.ok);
});

test("a straight line is forecast exactly by the trend method", () => {
  const out = compute({ ...blank, series: "10 12 14 16 18 20", alpha: "0.5", beta: "0.5", horizon: "1" });
  assert.strictEqual(out.highlight.value, "22");
  assert.ok(out.highlight.label.includes("Holt"));
});

test("bad series and bad settings give errors, not crashes", () => {
  assert.strictEqual(compute({ ...blank, series: "1 2" }).ok, false);
  assert.strictEqual(compute({ ...blank, series: "1 2 x 4 5" }).ok, false);
  assert.strictEqual(compute({ ...SAMPLE, alpha: "2" }).ok, false);
  assert.strictEqual(compute({ ...SAMPLE, periods: "abc" }).ok, false);
  assert.strictEqual(compute({ ...SAMPLE, periods: "20" }).ok, false);
});

test("chart model joins the forecast to the last actual point", () => {
  const y = [10, 12, 14, 16, 18, 20];
  const cmp = compareMethods(y, { periods: 3, alpha: 0.5, beta: 0.5, horizon: 2 });
  const m = buildChartModel(y, cmp.best, 2);
  assert.strictEqual(m.actual.length, 6);
  assert.deepStrictEqual(m.future[0], { x: 6, y: 20 });
  assert.strictEqual(m.future.length, 3);
  assert.strictEqual(m.xMax, 8);
  assert.strictEqual(m.yMin, 0);
});

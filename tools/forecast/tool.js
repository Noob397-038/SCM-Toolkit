/* Demand Forecasting page. compute() and the chart model are pure and exported for tests. */

import { parseSeries, validateParams, compareMethods, buildSteps } from "./calc.js";
import { formatNumber } from "../../js/core/steps.js";
import { initToolPage, parseNumber, csvRowsFor } from "../../js/core/tool-page.js";

export const NAMES = ["series", "periods", "horizon", "alpha", "beta"];
export const SAMPLE = { series: "120\n132\n125\n140\n138\n151\n149\n160\n158\n171\n169\n180", periods: "3", horizon: "3", alpha: "0.5", beta: "0.3" };
export const DEFAULTS = { periods: 3, horizon: 3, alpha: 0.3, beta: 0.1 };

const withDefault = (raw, fallback) => {
  const n = parseNumber(raw);
  return n === null ? fallback : n;
};

export function toParams(raw) {
  return {
    periods: withDefault(raw.periods, DEFAULTS.periods),
    horizon: withDefault(raw.horizon, DEFAULTS.horizon),
    alpha: withDefault(raw.alpha, DEFAULTS.alpha),
    beta: withDefault(raw.beta, DEFAULTS.beta)
  };
}

/** Round axis limits and step that cover [min, max] in about `count` steps. */
export function niceScale(min, max, count = 4) {
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  const span = hi - lo || Math.abs(hi) || 1;
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
  return { min: Math.floor(lo / step) * step, max: Math.ceil(hi / step) * step, step };
}

/** Points for the chart: actual line, best method's past forecasts, and the future forecast joined to the last actual. */
export function buildChartModel(y, best, horizon) {
  const actual = y.map((v, i) => ({ x: i + 1, y: v }));
  const past = best.forecasts.map((v, i) => (v === null ? null : { x: i + 1, y: v })).filter(Boolean);
  const future = [{ x: y.length, y: y[y.length - 1] }, ...best.future.slice(0, horizon).map((v, i) => ({ x: y.length + i + 1, y: v }))];
  const all = [...actual, ...past, ...future];
  const ys = all.map((p) => p.y);
  const scale = niceScale(Math.min(...ys), Math.max(...ys), 4);
  return { actual, past, future, xMax: y.length + horizon, yMin: scale.min, yMax: scale.max, yStep: scale.step };
}

export function compute(raw) {
  const parsed = parseSeries(raw.series);
  if (parsed.errors.length > 0) {
    return { ok: false, errors: parsed.errors };
  }
  const params = toParams(raw);
  const paramErrors = validateParams(params, parsed.values.length);
  if (paramErrors.length > 0) {
    return { ok: false, errors: paramErrors };
  }
  const y = parsed.values;
  const cmp = compareMethods(y, params);
  if (!cmp.best) {
    return { ok: false, errors: ["Not enough periods to compare the methods. Add more past demand or use fewer moving average periods."] };
  }
  const f = (n) => formatNumber(n, 2);
  const best = cmp.best;
  const rows = [
    { label: "Best method (lowest MAD)", value: best.name },
    { label: "Periods compared", value: String(cmp.evaluated) },
    ...best.future.map((v, i) => ({ label: `Forecast, period +${i + 1}`, value: f(v) })),
    { label: "Best method MAD", value: f(best.measures.mad), total: true }
  ];
  const steps = buildSteps(y, params, cmp);
  const tableRows = cmp.methods.map((m) => [m.name, m.future[0], m.measures.mad, m.measures.mape, m.measures.rmse, m.measures.bias]);
  const results = [
    ["Best method", best.name],
    ["Periods compared", cmp.evaluated],
    ...best.future.map((v, i) => [`Best forecast, period +${i + 1}`, v])
  ];
  const csvRows = csvRowsFor({
    title: "SCM-Toolkit - Demand Forecasting",
    inputs: [["Past periods", y.length], ["Moving average periods", params.periods], ["Alpha", params.alpha], ["Beta", params.beta], ["Periods to forecast", params.horizon], ["Past demand", y.join(" ")]],
    results,
    steps
  });
  csvRows.splice(csvRows.findIndex((r) => r[0] === "Working"), 0,
    ["Method comparison", "Next forecast", "MAD", "MAPE %", "RMSE", "Bias"], ...tableRows, []);
  return {
    ok: true,
    highlight: {
      label: `Forecast for the next period (${best.short})`,
      value: f(best.future[0]),
      sub: `Lowest MAD on the last ${cmp.evaluated} periods: ${f(best.measures.mad)}`
    },
    rows,
    steps,
    csvRows,
    draw: (container) => drawExtras(container, y, cmp, params.horizon)
  };
}

const SVG_NS = "http://www.w3.org/2000/svg";

function svg(tag, attrs, text) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    node.setAttribute(k, String(v));
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function drawExtras(container, y, cmp, horizon) {
  const f = (n) => formatNumber(n, 2);
  const wrap = document.createElement("div");
  wrap.className = "data-table-wrap";
  const table = document.createElement("table");
  table.className = "data-table";
  const head = table.createTHead().insertRow();
  for (const h of ["Method", "Next forecast", "MAD", "MAPE %", "RMSE", "Bias"]) {
    const th = document.createElement("th");
    th.scope = "col";
    th.textContent = h;
    head.appendChild(th);
  }
  const body = table.createTBody();
  for (const m of cmp.methods) {
    const tr = body.insertRow();
    if (m === cmp.best) {
      tr.className = "is-best";
    }
    const cells = [m.name, f(m.future[0]), f(m.measures.mad), m.measures.mape === null ? "n/a" : f(m.measures.mape), f(m.measures.rmse), f(m.measures.bias)];
    cells.forEach((text, i) => {
      const cell = i === 0 ? document.createElement("th") : document.createElement("td");
      if (i === 0) {
        cell.scope = "row";
      }
      cell.textContent = text;
      tr.appendChild(cell);
    });
  }
  wrap.appendChild(table);
  container.appendChild(wrap);

  const model = buildChartModel(y, cmp.best, horizon);
  const W = 640;
  const H = 300;
  const pad = { l: 52, r: 16, t: 14, b: 32 };
  const sx = (x) => pad.l + ((x - 1) / Math.max(1, model.xMax - 1)) * (W - pad.l - pad.r);
  const span = model.yMax - model.yMin || 1;
  const sy = (v) => H - pad.b - ((v - model.yMin) / span) * (H - pad.t - pad.b);
  const chart = svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `Chart of past demand and the ${cmp.best.name} forecast for the next ${horizon} periods` });
  for (let v = model.yMin; v <= model.yMax + model.yStep / 2; v += model.yStep) {
    chart.appendChild(svg("line", { x1: pad.l, x2: W - pad.r, y1: sy(v), y2: sy(v), stroke: "rgba(20,19,18,.15)" }));
    chart.appendChild(svg("text", { x: pad.l - 6, y: sy(v) + 4, "text-anchor": "end", "font-size": 11, fill: "#4F4A43" }, formatNumber(v, 0)));
  }
  const step = Math.max(1, Math.ceil(model.xMax / 10));
  for (let x = 1; x <= model.xMax; x += step) {
    chart.appendChild(svg("text", { x: sx(x), y: H - 10, "text-anchor": "middle", "font-size": 11, fill: "#4F4A43" }, String(x)));
  }
  const path = (pts) => pts.map((p, i) => `${i === 0 ? "M" : "L"}${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`).join(" ");
  chart.appendChild(svg("path", { d: path(model.past), fill: "none", stroke: "#B4451F", "stroke-width": 2, "stroke-dasharray": "5 4" }));
  chart.appendChild(svg("path", { d: path(model.future), fill: "none", stroke: "#8C6A24", "stroke-width": 2.5, "stroke-dasharray": "2 3" }));
  chart.appendChild(svg("path", { d: path(model.actual), fill: "none", stroke: "#141312", "stroke-width": 2.5 }));
  for (const p of model.actual) {
    chart.appendChild(svg("circle", { cx: sx(p.x), cy: sy(p.y), r: 3, fill: "#141312" }));
  }
  for (const p of model.future.slice(1)) {
    chart.appendChild(svg("circle", { cx: sx(p.x), cy: sy(p.y), r: 3.5, fill: "#8C6A24" }));
  }
  const box = document.createElement("div");
  box.className = "chart-box";
  box.appendChild(chart);
  const legend = document.createElement("ul");
  legend.className = "chart-legend";
  for (const [color, label] of [["#141312", "Actual demand"], ["#B4451F", `${cmp.best.name}: past forecasts`], ["#8C6A24", "Forecast ahead"]]) {
    const li = document.createElement("li");
    const sw = document.createElement("span");
    sw.className = "chart-legend__swatch";
    sw.style.backgroundColor = color;
    li.appendChild(sw);
    li.appendChild(document.createTextNode(label));
    legend.appendChild(li);
  }
  box.appendChild(legend);
  container.appendChild(box);
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", () => {
    initToolPage({ id: "forecast", names: NAMES, sample: SAMPLE, csvFilename: "demand-forecast.csv", compute });
  });
}

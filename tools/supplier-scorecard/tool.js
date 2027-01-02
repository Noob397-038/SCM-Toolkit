/* Supplier Scorecard page. compute() is pure and exported for tests; the DOM work is in js/core/tool-page.js. */

import { scoreSuppliers, MAX_CRITERIA, MAX_SUPPLIERS } from "./calc.js";
import { formatNumber } from "../../js/core/steps.js";
import { initToolPage, parseNumber, csvRowsFor } from "../../js/core/tool-page.js";

const range = (n) => Array.from({ length: n }, (_, i) => i + 1);

export const NAMES = [
  "scale",
  ...range(MAX_CRITERIA).flatMap((c) => [`cn${c}`, `cw${c}`]),
  ...range(MAX_SUPPLIERS).map((s) => `sn${s}`),
  ...range(MAX_SUPPLIERS).flatMap((s) => range(MAX_CRITERIA).map((c) => `sc_${s}_${c}`))
];

const sampleCriteria = [["Price", 30], ["Quality", 25], ["Delivery reliability", 20], ["Lead time", 10], ["Flexibility", 5], ["Payment terms", 10]];
const sampleSuppliers = [["Supplier A", [4, 3, 5, 4, 3, 2]], ["Supplier B", [3, 5, 4, 3, 4, 4]], ["Supplier C", [5, 2, 3, 5, 2, 3]]];

export const SAMPLE = (() => {
  const raw = { scale: "5" };
  sampleCriteria.forEach(([name, weight], i) => {
    raw[`cn${i + 1}`] = name;
    raw[`cw${i + 1}`] = String(weight);
  });
  sampleSuppliers.forEach(([name, scores], s) => {
    raw[`sn${s + 1}`] = name;
    scores.forEach((v, c) => {
      raw[`sc_${s + 1}_${c + 1}`] = String(v);
    });
  });
  return raw;
})();

/** Read the grid into the shape calc.js expects. Blank criterion rows and blank supplier columns are ignored. */
export function toInput(raw) {
  const errors = [];
  const criteria = [];
  const criterionRows = [];
  range(MAX_CRITERIA).forEach((c) => {
    const name = (raw[`cn${c}`] || "").trim();
    if (name !== "") {
      const weight = parseNumber(raw[`cw${c}`] || "");
      if (weight === null) {
        errors.push(`Enter a weight for "${name}".`);
      }
      criteria.push({ name, weight: weight === null ? NaN : weight });
      criterionRows.push(c);
    }
  });
  const suppliers = [];
  range(MAX_SUPPLIERS).forEach((s) => {
    const name = (raw[`sn${s}`] || "").trim();
    if (name !== "") {
      const scores = criterionRows.map((c) => {
        const v = parseNumber(raw[`sc_${s}_${c}`] || "");
        return v === null ? NaN : v;
      });
      suppliers.push({ name, scores });
    }
  });
  return { input: { scaleMax: parseNumber(raw.scale) ?? 5, criteria, suppliers }, errors };
}

export function compute(raw) {
  const { input, errors } = toInput(raw);
  if (errors.length > 0) {
    return { ok: false, errors };
  }
  const out = scoreSuppliers(input);
  if (!out.ok) {
    return out;
  }
  const r = out.result;
  const f = (n) => formatNumber(n, 2);
  const rows = r.ranked.map((s) => ({ label: `${s.rank}. ${s.name}`, value: `${f(s.weighted)} (${f(s.percent)}%)` }));
  const lead = r.tied ? "Tied for first place" : `Ahead of ${r.runnerUp.name} by ${f(r.margin)}`;
  const csvRows = csvRowsFor({
    title: "SCM-Toolkit - Supplier Scorecard",
    inputs: [["Score scale (top score)", r.scaleMax], ...r.criteria.map((c) => [`Weight: ${c.name}`, c.weight])],
    results: r.ranked.map((s) => [`Rank ${s.rank}: ${s.name}`, s.weighted]),
    steps: out.steps
  });
  const at = csvRows.findIndex((row) => row[0] === "Working");
  csvRows.splice(at, 0,
    ["Scores", ...r.criteria.map((c) => c.name), "Weighted score", "Rank"],
    ...r.suppliers.map((s) => [s.name, ...s.scores, s.weighted, s.rank]), []);
  return {
    ok: true,
    highlight: {
      label: r.tied ? "Top suppliers (tied)" : "Best supplier",
      value: r.tied ? r.ranked.filter((s) => s.rank === 1).map((s) => s.name).join(", ") : r.winner.name,
      sub: `Weighted score ${f(r.winner.weighted)} out of ${r.scaleMax} (${f(r.winner.percent)}%). ${lead}.`
    },
    rows,
    steps: out.steps,
    csvRows,
    draw: (container) => drawExtras(container, r)
  };
}

function cell(tag, text, scope) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (scope) {
    node.scope = scope;
  }
  return node;
}

function drawExtras(container, r) {
  const f = (n) => formatNumber(n, 2);
  const list = document.createElement("ul");
  list.className = "bar-list";
  list.setAttribute("aria-label", "Weighted scores");
  for (const s of r.ranked) {
    const li = document.createElement("li");
    li.className = `bar-list__item${s.rank === 1 ? " is-best" : ""}`;
    li.appendChild(cell("span", s.name));
    const track = document.createElement("span");
    track.className = "bar-list__track";
    const fill = document.createElement("span");
    fill.className = "bar-list__fill";
    fill.style.width = `${Math.max(0, Math.min(100, s.percent))}%`;
    track.appendChild(fill);
    li.appendChild(track);
    li.appendChild(cell("span", f(s.weighted)));
    list.appendChild(li);
  }
  container.appendChild(list);

  const wrap = document.createElement("div");
  wrap.className = "data-table-wrap";
  wrap.style.marginTop = "1rem";
  const table = document.createElement("table");
  table.className = "data-table";
  const head = table.createTHead().insertRow();
  head.appendChild(cell("th", "Weighted contribution", "col"));
  for (const c of r.criteria) {
    head.appendChild(cell("th", `${c.name} (${f(r.shares[r.criteria.indexOf(c)] * 100)}%)`, "col"));
  }
  const body = table.createTBody();
  for (const s of r.suppliers) {
    const tr = body.insertRow();
    tr.appendChild(cell("th", s.name, "row"));
    s.contributions.forEach((v) => tr.appendChild(cell("td", f(v))));
  }
  const best = body.insertRow();
  best.className = "is-best";
  best.appendChild(cell("th", "Highest score on", "row"));
  r.bestPerCriterion.forEach((b) => best.appendChild(cell("td", b.suppliers.join(", "))));
  wrap.appendChild(table);
  container.appendChild(wrap);
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", () => {
    initToolPage({ id: "supplier-scorecard", names: NAMES, sample: SAMPLE, csvFilename: "supplier-scorecard.csv", compute });
  });
}

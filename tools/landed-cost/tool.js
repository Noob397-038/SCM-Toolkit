/* Landed Cost Calculator page. Pure compute() is exported for tests; the DOM work is in js/core/tool-page.js. */

import { calcLandedCost } from "./calc.js";
import { formatNumber } from "../../js/core/steps.js";
import { initToolPage, parseNumber, csvRowsFor } from "../../js/core/tool-page.js";

export const NAMES = ["quantity", "unitCost", "freight", "insurancePct", "dutyPct", "otherDutyPct", "vatPct", "vatRecoverable", "clearing", "inland", "other"];

export const SAMPLE = {
  quantity: "1000", unitCost: "10", freight: "1500", insurancePct: "0.5", dutyPct: "10", otherDutyPct: "5", vatPct: "15",
  vatRecoverable: "no", clearing: "300", inland: "200", other: "100"
};

const orZero = (raw) => {
  const n = parseNumber(raw);
  return n === null ? 0 : n;
};

export function toInputs(raw) {
  return {
    quantity: parseNumber(raw.quantity) ?? NaN,
    unitCost: parseNumber(raw.unitCost) ?? NaN,
    freight: orZero(raw.freight),
    insurancePct: orZero(raw.insurancePct),
    dutyPct: orZero(raw.dutyPct),
    otherDutyPct: orZero(raw.otherDutyPct),
    vatPct: orZero(raw.vatPct),
    vatRecoverable: raw.vatRecoverable === "yes",
    clearing: orZero(raw.clearing),
    inland: orZero(raw.inland),
    other: orZero(raw.other)
  };
}

export function compute(raw) {
  const inputs = toInputs(raw);
  const out = calcLandedCost(inputs);
  if (!out.ok) {
    return out;
  }
  const r = out.result;
  const f = (n) => formatNumber(n, 2);
  const rows = [
    { label: "Goods value", value: f(r.goods) },
    { label: "Freight", value: f(r.freight) },
    { label: "Insurance", value: f(r.insurance) },
    { label: "CIF value", value: f(r.cif) },
    { label: "Customs duty", value: f(r.duty) },
    { label: "Other duty", value: f(r.otherDuty) },
    { label: r.vatRecoverable ? "VAT (recoverable, not in cost)" : "VAT", value: f(r.vat) },
    { label: "Handling and local costs", value: f(r.handling) },
    { label: "Total landed cost", value: f(r.total), total: true }
  ];
  const results = rows.map((row) => [row.label, row.value]);
  return {
    ok: true,
    highlight: {
      label: "Landed cost per unit",
      value: f(r.perUnit),
      sub: `Total ${f(r.total)}, which is ${f(r.upliftPct)}% above the goods value`
    },
    rows,
    steps: out.steps,
    csvRows: csvRowsFor({
      title: "SCM-Toolkit - Landed Cost Calculator",
      inputs: [["Quantity", inputs.quantity], ["Unit cost", inputs.unitCost], ["Freight", inputs.freight], ["Insurance rate %", inputs.insurancePct],
        ["Customs duty rate %", inputs.dutyPct], ["Other duty rate %", inputs.otherDutyPct], ["VAT rate %", inputs.vatPct],
        ["VAT recoverable", inputs.vatRecoverable ? "yes" : "no"], ["Clearing and port", inputs.clearing], ["Inland transport", inputs.inland], ["Other costs", inputs.other]],
      results,
      steps: out.steps
    })
  };
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", () => {
    initToolPage({ id: "landed-cost", names: NAMES, sample: SAMPLE, csvFilename: "landed-cost.csv", compute });
  });
}

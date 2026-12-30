/* EOQ Calculator page controller and pure view-model helpers */

import { calcEoq, resolveHoldingCost } from "./calc.js";
import { formatNumber, renderSteps } from "../../js/core/steps.js";
import { downloadCsv } from "../../js/core/csv.js";
import { readHash, writeHash, decodeState } from "../../js/core/url-state.js";
import { storage } from "../../js/core/storage.js";

export const STORAGE_KEY = "eoq:last-inputs";

export const SAMPLE_INPUTS = {
  demand: "12000",
  orderCost: "100",
  holdingCost: "6",
  unitCost: "",
  holdingRatePercent: ""
};

export const EMPTY_INPUTS = {
  demand: "",
  orderCost: "",
  holdingCost: "",
  unitCost: "",
  holdingRatePercent: ""
};

export const URL_SCHEMA = {
  d: "string",
  s: "string",
  h: "string",
  uc: "string",
  hr: "string"
};

export const TEXT = {
  errorHeading: "Please check these inputs:",
  copyLink: "Copy link",
  copiedLink: "Copied",
  hint: "Enter annual demand, ordering cost, and holding cost, or click Use sample data.",
  exactLabel: (exact) => `Exact value: ${exact} units`,
  csvFilename: "eoq-calculation.csv"
};

function parseOptionalNumber(rawValue) {
  if (typeof rawValue !== "string") {
    return null;
  }
  const trimmed = rawValue.trim();
  if (trimmed === "") {
    return null;
  }
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : NaN;
}

/**
 * Check whether any raw form field has non-empty text.
 */
export function hasAnyInput(raw) {
  if (!raw || typeof raw !== "object") {
    return false;
  }
  return Object.values(raw).some((value) => typeof value === "string" && value.trim() !== "");
}

/**
 * Convert raw form strings into numeric inputs for calcEoq.
 * Empty fields become null; invalid text becomes NaN; holdingRatePercent is divided by 100.
 */
export function parseRawInputs(raw) {
  const source = raw && typeof raw === "object" ? raw : EMPTY_INPUTS;
  const demand = parseOptionalNumber(source.demand);
  const orderCost = parseOptionalNumber(source.orderCost);
  const holdingCost = parseOptionalNumber(source.holdingCost);
  const unitCost = parseOptionalNumber(source.unitCost);
  const holdingRatePct = parseOptionalNumber(source.holdingRatePercent);

  let holdingRate = null;
  if (holdingRatePct !== null) {
    holdingRate = Number.isNaN(holdingRatePct) ? NaN : holdingRatePct / 100;
  }

  return {
    demand,
    orderCost,
    holdingCost,
    unitCost,
    holdingRate
  };
}

/**
 * Map raw form inputs to compact URL hash state keys.
 */
export function rawToHashState(raw) {
  const source = raw && typeof raw === "object" ? raw : EMPTY_INPUTS;
  return {
    d: (source.demand || "").trim(),
    s: (source.orderCost || "").trim(),
    h: (source.holdingCost || "").trim(),
    uc: (source.unitCost || "").trim(),
    hr: (source.holdingRatePercent || "").trim()
  };
}

/**
 * Map decoded URL hash state back to raw form input fields.
 */
export function hashStateToRaw(state) {
  const source = state && typeof state === "object" ? state : {};
  return {
    demand: typeof source.d === "string" ? source.d : "",
    orderCost: typeof source.s === "string" ? source.s : "",
    holdingCost: typeof source.h === "string" ? source.h : "",
    unitCost: typeof source.uc === "string" ? source.uc : "",
    holdingRatePercent: typeof source.hr === "string" ? source.hr : ""
  };
}

/**
 * Pure function that builds the display rows for the EOQ results table.
 */
export function buildResultsModel(calcOutput) {
  if (!calcOutput || !calcOutput.ok || !calcOutput.result) {
    return null;
  }

  const r = calcOutput.result;
  const rows = [
    {
      label: "Order quantity (exact)",
      value: `${formatNumber(r.quantity, 4)} units`,
      isTotal: false
    },
    {
      label: "Orders per year",
      value: `${formatNumber(r.ordersPerYear, 2)} orders/year`,
      isTotal: false
    },
    {
      label: "Time between orders",
      value: `${formatNumber(r.daysBetweenOrders, 2)} days`,
      isTotal: false
    },
    {
      label: "Annual ordering cost",
      value: `${formatNumber(r.orderingCost, 2)} cost`,
      isTotal: false
    },
    {
      label: "Annual holding cost",
      value: `${formatNumber(r.holdingCost, 2)} cost`,
      isTotal: false
    },
    {
      label: "Total relevant cost",
      value: `${formatNumber(r.totalRelevantCost, 2)} cost`,
      isTotal: true
    }
  ];

  if (r.purchaseCost !== null && r.totalCost !== null) {
    rows.push(
      {
        label: "Annual purchase cost",
        value: `${formatNumber(r.purchaseCost, 2)} cost`,
        isTotal: false
      },
      {
        label: "Total annual cost",
        value: `${formatNumber(r.totalCost, 2)} cost`,
        isTotal: true
      }
    );
  }

  return {
    quantityRoundedText: `${formatNumber(r.quantityRounded, 0)} units`,
    quantityExactText: TEXT.exactLabel(formatNumber(r.quantity, 4)),
    rows
  };
}

/**
 * Pure function that builds CSV rows for inputs, results, and calculation steps.
 */
export function buildCsvRows(raw, calcOutput) {
  const rows = [
    ["Section", "Item", "Value", "Unit"]
  ];

  const numeric = parseRawInputs(raw);
  const resolvedH = resolveHoldingCost(numeric);

  rows.push(
    ["Inputs", "Annual demand", numeric.demand ?? "", "units/year"],
    ["Inputs", "Ordering cost per order", numeric.orderCost ?? "", "cost"],
    ["Inputs", "Holding cost per unit per year", resolvedH ?? numeric.holdingCost ?? "", "cost/unit/year"]
  );

  if (numeric.unitCost !== null && !Number.isNaN(numeric.unitCost)) {
    rows.push(["Inputs", "Unit cost", numeric.unitCost, "cost"]);
  }
  if (numeric.holdingRate !== null && !Number.isNaN(numeric.holdingRate)) {
    rows.push(["Inputs", "Holding rate (percent)", numeric.holdingRate * 100, "%"]);
  }

  if (calcOutput && calcOutput.ok && calcOutput.result) {
    const r = calcOutput.result;
    rows.push(
      ["Results", "EOQ (rounded)", r.quantityRounded, "units"],
      ["Results", "EOQ (exact)", r.quantity, "units"],
      ["Results", "Orders per year", r.ordersPerYear, "orders/year"],
      ["Results", "Time between orders", r.daysBetweenOrders, "days"],
      ["Results", "Annual ordering cost", r.orderingCost, "cost"],
      ["Results", "Annual holding cost", r.holdingCost, "cost"],
      ["Results", "Total relevant cost", r.totalRelevantCost, "cost"]
    );

    if (r.purchaseCost !== null && r.totalCost !== null) {
      rows.push(
        ["Results", "Annual purchase cost", r.purchaseCost, "cost"],
        ["Results", "Total annual cost", r.totalCost, "cost"]
      );
    }

    if (Array.isArray(calcOutput.steps)) {
      calcOutput.steps.forEach((step, index) => {
        rows.push([
          "Working",
          `${index + 1}. ${step.label}`,
          step.formula,
          ""
        ]);
        rows.push([
          "Working",
          `${index + 1}. Result`,
          step.value,
          step.unit || ""
        ]);
      });
    }
  }

  return rows;
}

function hasClipboard() {
  return (
    typeof navigator !== "undefined" &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === "function"
  );
}

function loadInitialRawInputs() {
  const fromHash = hashStateToRaw(decodeState(readHash(), URL_SCHEMA));
  if (hasAnyInput(fromHash)) {
    return fromHash;
  }

  const saved = storage.load(STORAGE_KEY, null);
  if (saved && typeof saved === "object" && !Array.isArray(saved)) {
    const normalized = {
      demand: typeof saved.demand === "string" ? saved.demand : "",
      orderCost: typeof saved.orderCost === "string" ? saved.orderCost : "",
      holdingCost: typeof saved.holdingCost === "string" ? saved.holdingCost : "",
      unitCost: typeof saved.unitCost === "string" ? saved.unitCost : "",
      holdingRatePercent: typeof saved.holdingRatePercent === "string" ? saved.holdingRatePercent : ""
    };
    if (hasAnyInput(normalized)) {
      return normalized;
    }
  }

  return { ...EMPTY_INPUTS };
}

export function initEoqPage() {
  if (typeof document === "undefined") {
    return;
  }

  const fields = {
    demand: document.getElementById("demand"),
    orderCost: document.getElementById("order-cost"),
    holdingCost: document.getElementById("holding-cost"),
    unitCost: document.getElementById("unit-cost"),
    holdingRatePercent: document.getElementById("holding-rate")
  };

  const derivedDetails = document.getElementById("derived-details");
  const sampleBtn = document.getElementById("sample-btn");
  const clearBtn = document.getElementById("clear-btn");
  const csvBtn = document.getElementById("csv-btn");
  const printBtn = document.getElementById("print-btn");
  const copyLinkBtn = document.getElementById("copy-link-btn");
  const hintEl = document.getElementById("results-hint");
  const errorsEl = document.getElementById("results-errors");
  const contentEl = document.getElementById("results-content");
  const primaryEl = document.getElementById("eoq-primary");
  const exactEl = document.getElementById("eoq-exact");
  const tbodyEl = document.getElementById("results-tbody");
  const stepsContainer = document.getElementById("steps-container");

  let lastOutput = null;

  function readRaw() {
    return {
      demand: fields.demand.value,
      orderCost: fields.orderCost.value,
      holdingCost: fields.holdingCost.value,
      unitCost: fields.unitCost.value,
      holdingRatePercent: fields.holdingRatePercent.value
    };
  }

  function applyRaw(raw) {
    fields.demand.value = raw.demand || "";
    fields.orderCost.value = raw.orderCost || "";
    fields.holdingCost.value = raw.holdingCost || "";
    fields.unitCost.value = raw.unitCost || "";
    fields.holdingRatePercent.value = raw.holdingRatePercent || "";

    if ((raw.unitCost && raw.unitCost.trim() !== "") || (raw.holdingRatePercent && raw.holdingRatePercent.trim() !== "")) {
      derivedDetails.open = true;
    }
  }

  function renderErrors(errors) {
    errorsEl.replaceChildren();
    const title = document.createElement("p");
    title.className = "eoq-errors__title";
    title.textContent = TEXT.errorHeading;

    const list = document.createElement("ul");
    list.className = "eoq-errors__list";
    for (const msg of errors) {
      const li = document.createElement("li");
      li.textContent = msg;
      list.append(li);
    }

    errorsEl.append(title, list);
  }

  function renderResults(model) {
    primaryEl.textContent = model.quantityRoundedText;
    exactEl.textContent = model.quantityExactText;

    tbodyEl.replaceChildren();
    for (const row of model.rows) {
      const tr = document.createElement("tr");
      if (row.isTotal) {
        tr.className = "is-total";
      }

      const th = document.createElement("th");
      th.scope = "row";
      th.textContent = row.label;

      const td = document.createElement("td");
      td.textContent = row.value;

      tr.append(th, td);
      tbodyEl.append(tr);
    }
  }

  function update(persist = true) {
    const raw = readRaw();

    if (persist) {
      writeHash(rawToHashState(raw));
      if (hasAnyInput(raw)) {
        storage.save(STORAGE_KEY, raw);
      } else {
        storage.remove(STORAGE_KEY);
      }
    }

    if (!hasAnyInput(raw)) {
      lastOutput = null;
      hintEl.hidden = false;
      errorsEl.hidden = true;
      contentEl.hidden = true;
      csvBtn.disabled = true;
      stepsContainer.replaceChildren();
      return;
    }

    const numeric = parseRawInputs(raw);
    const out = calcEoq(numeric);
    lastOutput = out;

    if (!out.ok) {
      hintEl.hidden = true;
      contentEl.hidden = true;
      errorsEl.hidden = false;
      csvBtn.disabled = true;
      renderErrors(out.errors);
      stepsContainer.replaceChildren();
      return;
    }

    hintEl.hidden = true;
    errorsEl.hidden = true;
    contentEl.hidden = false;
    csvBtn.disabled = false;

    const model = buildResultsModel(out);
    renderResults(model);
    renderSteps(stepsContainer, out.steps, { title: "Show the working" });
  }

  for (const inputEl of Object.values(fields)) {
    inputEl.addEventListener("input", () => update(true));
  }

  sampleBtn.addEventListener("click", () => {
    applyRaw(SAMPLE_INPUTS);
    derivedDetails.open = false;
    update(true);
  });

  clearBtn.addEventListener("click", () => {
    applyRaw(EMPTY_INPUTS);
    update(true);
  });

  csvBtn.addEventListener("click", () => {
    if (!lastOutput || !lastOutput.ok) {
      return;
    }
    const rows = buildCsvRows(readRaw(), lastOutput);
    downloadCsv(TEXT.csvFilename, rows);
  });

  function openStepsForPrint() {
    const detailsEl = stepsContainer.querySelector("details.steps");
    if (detailsEl) {
      detailsEl.open = true;
    }
  }

  printBtn.addEventListener("click", () => {
    openStepsForPrint();
    window.print();
  });

  window.addEventListener("beforeprint", openStepsForPrint);

  if (hasClipboard()) {
    let resetTimer = null;
    copyLinkBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(window.location.href);
        copyLinkBtn.textContent = TEXT.copiedLink;
        if (resetTimer !== null) {
          clearTimeout(resetTimer);
        }
        resetTimer = setTimeout(() => {
          copyLinkBtn.textContent = TEXT.copyLink;
          resetTimer = null;
        }, 2000);
      } catch {
        // Ignore clipboard errors.
      }
    });
  } else {
    copyLinkBtn.hidden = true;
  }

  const initial = loadInitialRawInputs();
  applyRaw(initial);
  update(false);
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initEoqPage);
  } else {
    initEoqPage();
  }
}

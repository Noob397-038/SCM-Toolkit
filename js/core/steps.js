/* Shared "show the working" calculation steps panel for SCM-Toolkit */

export const TEXT = {
  defaultTitle: "Show the working",
  copyButton: "Copy working",
  copiedButton: "Copied",
  resultPrefix: "Result:",
  notAvailable: "n/a",
  notArray: "Steps must be an array.",
  stepNotObject: (index) => `Step at index ${index} must be an object.`,
  missingLabel: (index) => `Step at index ${index} must have a non-empty label.`,
  missingFormula: (index) => `Step at index ${index} must have a non-empty formula.`,
  valuesNotArray: (index) => `Step at index ${index} must have a values array.`,
  valueItemNotObject: (stepIndex, valIndex) => `Step ${stepIndex} value at index ${valIndex} must be an object.`,
  missingValueName: (stepIndex, valIndex) => `Step ${stepIndex} value at index ${valIndex} must have a non-empty name.`,
  badValueNumber: (stepIndex, valIndex) => `Step ${stepIndex} value at index ${valIndex} must be a finite number.`,
  badResultValue: (index) => `Step at index ${index} must have a finite numeric value.`,
  badUnit: (index) => `Step at index ${index} unit must be a string.`
};

/**
 * Format a number with thousands separators and trimmed trailing zeros.
 * Non-finite numbers return "n/a"; -0 returns "0".
 */
export function formatNumber(n, decimals = 2) {
  if (typeof n !== "number" || !Number.isFinite(n)) {
    return TEXT.notAvailable;
  }

  const safeDecimals = Number.isInteger(decimals) && decimals >= 0 ? decimals : 2;
  const fixed = n.toFixed(safeDecimals);
  const negative = fixed.startsWith("-");
  const unsigned = negative ? fixed.slice(1) : fixed;
  const parts = unsigned.split(".");
  const intPart = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const fracPart = parts.length > 1 ? parts[1].replace(/0+$/, "") : "";
  const formatted = fracPart ? `${intPart}.${fracPart}` : intPart;

  if (formatted === "0" || /^0\.0+$/.test(formatted)) {
    return "0";
  }

  return negative ? `-${formatted}` : formatted;
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Validate an array of step objects.
 * Returns an array of problem strings; empty when valid.
 */
export function validateSteps(steps) {
  const problems = [];

  if (!Array.isArray(steps)) {
    problems.push(TEXT.notArray);
    return problems;
  }

  steps.forEach((step, index) => {
    if (!isPlainObject(step)) {
      problems.push(TEXT.stepNotObject(index));
      return;
    }

    if (typeof step.label !== "string" || step.label.trim() === "") {
      problems.push(TEXT.missingLabel(index));
    }

    if (typeof step.formula !== "string" || step.formula.trim() === "") {
      problems.push(TEXT.missingFormula(index));
    }

    if (!Array.isArray(step.values)) {
      problems.push(TEXT.valuesNotArray(index));
    } else {
      step.values.forEach((item, valIndex) => {
        if (!isPlainObject(item)) {
          problems.push(TEXT.valueItemNotObject(index, valIndex));
          return;
        }
        if (typeof item.name !== "string" || item.name.trim() === "") {
          problems.push(TEXT.missingValueName(index, valIndex));
        }
        if (typeof item.value !== "number" || !Number.isFinite(item.value)) {
          problems.push(TEXT.badValueNumber(index, valIndex));
        }
        if (item.unit !== undefined && typeof item.unit !== "string") {
          problems.push(TEXT.badUnit(index));
        }
      });
    }

    if (typeof step.value !== "number" || !Number.isFinite(step.value)) {
      problems.push(TEXT.badResultValue(index));
    }

    if (step.unit !== undefined && typeof step.unit !== "string") {
      problems.push(TEXT.badUnit(index));
    }
  });

  return problems;
}

function formatWithUnit(value, unit, decimals = 2) {
  const numText = formatNumber(value, decimals);
  const unitText = typeof unit === "string" && unit.trim() !== "" ? ` ${unit.trim()}` : "";
  return `${numText}${unitText}`;
}

/**
 * Convert steps into plain text suitable for copying to the clipboard.
 */
export function stepsToText(steps) {
  if (!Array.isArray(steps) || steps.length === 0) {
    return "";
  }

  return steps
    .map((step, index) => {
      const lines = [
        `${index + 1}. ${step.label}`,
        `   ${step.formula}`
      ];

      if (Array.isArray(step.values)) {
        for (const item of step.values) {
          lines.push(`   ${item.name} = ${formatWithUnit(item.value, item.unit)}`);
        }
      }

      lines.push(`   ${TEXT.resultPrefix} ${formatWithUnit(step.value, step.unit)}`);
      return lines.join("\n");
    })
    .join("\n\n");
}

function hasClipboard() {
  return (
    typeof navigator !== "undefined" &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === "function"
  );
}

/**
 * Render an accessible, collapsible "Show the working" panel into container.
 * Clears the container first so calling it again re-renders cleanly.
 */
export function renderSteps(container, steps, options = {}) {
  if (!container || typeof document === "undefined") {
    return;
  }

  const decimals = options.decimals ?? 2;
  const titleText = typeof options.title === "string" && options.title.trim() !== ""
    ? options.title
    : TEXT.defaultTitle;

  container.replaceChildren();

  const details = document.createElement("details");
  details.className = "steps";
  if (options.open === true) {
    details.open = true;
  }

  const summary = document.createElement("summary");
  summary.className = "steps__summary";
  summary.textContent = titleText;
  details.append(summary);

  const body = document.createElement("div");
  body.className = "steps__body";

  if (hasClipboard()) {
    const actions = document.createElement("div");
    actions.className = "steps__actions";

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "btn steps__copy";
    copyBtn.textContent = TEXT.copyButton;

    let resetTimer = null;
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(stepsToText(steps));
        copyBtn.textContent = TEXT.copiedButton;
        if (resetTimer !== null) {
          clearTimeout(resetTimer);
        }
        resetTimer = setTimeout(() => {
          copyBtn.textContent = TEXT.copyButton;
          resetTimer = null;
        }, 2000);
      } catch {
        // Ignore clipboard errors (for example permission denied).
      }
    });

    actions.append(copyBtn);
    body.append(actions);
  }

  const list = document.createElement("ol");
  list.className = "steps__list";

  for (const step of steps) {
    const item = document.createElement("li");
    item.className = "steps__item";

    const label = document.createElement("div");
    label.className = "steps__label";
    label.textContent = step.label;

    const formula = document.createElement("code");
    formula.className = "steps__formula";
    formula.textContent = step.formula;

    item.append(label, formula);

    if (Array.isArray(step.values) && step.values.length > 0) {
      const valuesList = document.createElement("ul");
      valuesList.className = "steps__values";
      for (const val of step.values) {
        const valItem = document.createElement("li");
        valItem.className = "steps__value";
        valItem.textContent = `${val.name} = ${formatWithUnit(val.value, val.unit, decimals)}`;
        valuesList.append(valItem);
      }
      item.append(valuesList);
    }

    const result = document.createElement("p");
    result.className = "steps__result";
    result.textContent = `${TEXT.resultPrefix} ${formatWithUnit(step.value, step.unit, decimals)}`;
    item.append(result);

    list.append(item);
  }

  body.append(list);
  details.append(body);
  container.append(details);
}

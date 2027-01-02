/* Shared page engine for simple calculator tools.
 * A tool supplies: field names, a compute(raw) function and some element ids.
 * This module reads the form, calls compute, shows results, the working, CSV, print and link.
 * Pure helpers are exported so they can be tested in Node. DOM code only runs in a browser.
 */

import { renderSteps } from "./steps.js";
import { downloadCsv } from "./csv.js";
import { readHash, writeHash, decodeState, encodeState } from "./url-state.js";
import { storage } from "./storage.js";

const TEXT = {
  errorHeading: "Please check these inputs:",
  copied: "Copied",
  copyLink: "Copy link"
};

/** Parse a number typed by a person. "" gives null, text that is not a number gives NaN. Commas are ignored. */
export function parseNumber(raw) {
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : NaN;
  }
  if (typeof raw !== "string") {
    return null;
  }
  const text = raw.trim().replace(/,/g, "");
  if (text === "") {
    return null;
  }
  const n = Number(text);
  return Number.isFinite(n) ? n : NaN;
}

/** True when any field holds non-blank text. */
export function hasAnyInput(raw) {
  if (!raw || typeof raw !== "object") {
    return false;
  }
  return Object.values(raw).some((v) => typeof v === "string" && v.trim() !== "");
}

/** Build a raw object with every field name set to a string (blank when missing). */
export function normaliseRaw(names, source) {
  const raw = {};
  for (const name of names) {
    const v = source && source[name];
    raw[name] = typeof v === "string" ? v : v === undefined || v === null ? "" : String(v);
  }
  return raw;
}

/** Map full field names to short URL keys ("f0", "f1", ...), stable by position. */
export function makeKeymap(names) {
  const map = {};
  names.forEach((name, i) => {
    map[name] = `f${i}`;
  });
  return map;
}

/** Short-key state object for the URL: blank fields are left out. */
export function rawToState(raw, keymap) {
  const state = {};
  for (const [name, short] of Object.entries(keymap)) {
    if (raw && typeof raw[name] === "string" && raw[name].trim() !== "") {
      state[short] = raw[name];
    }
  }
  return state;
}

export function rawToHash(raw, keymap) {
  return encodeState(rawToState(raw, keymap));
}

export function hashToRaw(hashString, keymap) {
  const schema = {};
  for (const short of Object.values(keymap)) {
    schema[short] = "string";
  }
  const state = decodeState(hashString, schema);
  const raw = {};
  for (const [name, short] of Object.entries(keymap)) {
    raw[name] = typeof state[short] === "string" ? state[short] : "";
  }
  return raw;
}

/** Standard CSV layout: title, inputs, results, then the working. rows are [label, value] pairs. */
export function csvRowsFor({ title, inputs, results, steps }) {
  const rows = [[title], [], ["Inputs"], ...inputs.map(([label, value]) => [label, value])];
  rows.push([], ["Results"], ...results.map(([label, value]) => [label, value]));
  rows.push([], ["Working", "Formula", "Result", "Unit"]);
  for (const step of steps || []) {
    rows.push([step.label, step.formula, step.value, step.unit || ""]);
  }
  rows.push([], ["Designed by Siam, built with AI assistance. Examples use sample data."]);
  return rows;
}

/** Split text on newlines, commas, semicolons, tabs and spaces into non-empty pieces. */
export function splitList(text) {
  if (typeof text !== "string") {
    return [];
  }
  return text.split(/[\n\r,;\t ]+/).filter((piece) => piece !== "");
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function hasClipboard() {
  return typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function";
}

/**
 * cfg: {
 *   id, names: [field names], sample: {name: text}, csvFilename,
 *   compute(raw) -> { ok:false, errors:[...] } | { ok:true, highlight:{label,value,sub}, rows:[{label,value,total}], steps, csvRows, draw?(container) }
 * }
 * Expected page elements: [data-field="name"] inputs, #sample-btn, #clear-btn, #csv-btn, #print-btn, #copy-link-btn,
 * #results-hint, #results-errors, #results-content, #tool-primary-label, #tool-primary, #tool-sub, #results-tbody,
 * #extra-region, #steps-container.
 */
export function initToolPage(cfg) {
  const byId = (id) => document.getElementById(id);
  const fields = {};
  document.querySelectorAll("[data-field]").forEach((node) => {
    fields[node.dataset.field] = node;
  });
  const keymap = makeKeymap(cfg.names);
  const storageKey = `${cfg.id}:last-inputs`;
  let lastOutput = null;

  function readRaw() {
    const raw = {};
    for (const name of cfg.names) {
      raw[name] = fields[name] ? fields[name].value : "";
    }
    return raw;
  }

  function writeRaw(raw) {
    for (const name of cfg.names) {
      if (fields[name]) {
        fields[name].value = raw[name] || "";
      }
    }
  }

  function showErrors(errors) {
    const box = byId("results-errors");
    box.replaceChildren();
    if (!errors || errors.length === 0) {
      box.hidden = true;
      return;
    }
    box.appendChild(el("p", "tool-errors__title", TEXT.errorHeading));
    const list = el("ul", "tool-errors__list");
    for (const message of errors) {
      list.appendChild(el("li", "", message));
    }
    box.appendChild(list);
    box.hidden = false;
  }

  function render(out) {
    const hint = byId("results-hint");
    const content = byId("results-content");
    const steps = byId("steps-container");
    const extra = byId("extra-region");
    lastOutput = null;
    if (out === null) {
      hint.hidden = false;
      content.hidden = true;
      showErrors([]);
      steps.replaceChildren();
      if (extra) {
        extra.replaceChildren();
      }
      return;
    }
    hint.hidden = true;
    if (!out.ok) {
      content.hidden = true;
      showErrors(out.errors);
      steps.replaceChildren();
      if (extra) {
        extra.replaceChildren();
      }
      return;
    }
    showErrors([]);
    content.hidden = false;
    lastOutput = out;
    byId("tool-primary-label").textContent = out.highlight.label;
    byId("tool-primary").textContent = out.highlight.value;
    byId("tool-sub").textContent = out.highlight.sub || "";
    const tbody = byId("results-tbody");
    tbody.replaceChildren();
    for (const row of out.rows) {
      const tr = el("tr", row.total ? "is-total" : "");
      tr.appendChild(el("th", "", row.label)).setAttribute("scope", "row");
      tr.appendChild(el("td", "", row.value));
      tbody.appendChild(tr);
    }
    if (extra) {
      extra.replaceChildren();
      if (typeof out.draw === "function") {
        out.draw(extra);
      }
    }
    const wasOpen = Boolean(steps.querySelector("details[open]"));
    renderSteps(steps, out.steps, { open: wasOpen });
  }

  function update(persist) {
    const raw = readRaw();
    let out = null;
    if (hasAnyInput(raw)) {
      try {
        out = cfg.compute(raw);
      } catch {
        out = { ok: false, errors: ["Something went wrong with these inputs. Please check them."] };
      }
    }
    render(out);
    if (persist) {
      writeHash(rawToState(raw, keymap));
      storage.save(storageKey, raw);
    }
  }

  function loadInitial() {
    const fromHash = hashToRaw(readHash(), keymap);
    if (hasAnyInput(fromHash)) {
      return fromHash;
    }
    const saved = storage.load(storageKey, null);
    if (saved && typeof saved === "object") {
      return normaliseRaw(cfg.names, saved);
    }
    return normaliseRaw(cfg.names, {});
  }

  for (const name of cfg.names) {
    const node = fields[name];
    if (node) {
      node.addEventListener("input", () => update(true));
      node.addEventListener("change", () => update(true));
    }
  }
  byId("sample-btn").addEventListener("click", () => {
    writeRaw(normaliseRaw(cfg.names, cfg.sample));
    update(true);
  });
  byId("clear-btn").addEventListener("click", () => {
    writeRaw(normaliseRaw(cfg.names, {}));
    update(true);
  });
  byId("csv-btn").addEventListener("click", () => {
    if (lastOutput) {
      downloadCsv(cfg.csvFilename, lastOutput.csvRows);
    }
  });
  byId("print-btn").addEventListener("click", () => window.print());
  window.addEventListener("beforeprint", () => {
    document.querySelectorAll("details.steps").forEach((d) => {
      d.open = true;
    });
  });
  const copyBtn = byId("copy-link-btn");
  if (hasClipboard()) {
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(window.location.href);
        copyBtn.textContent = TEXT.copied;
        setTimeout(() => {
          copyBtn.textContent = TEXT.copyLink;
        }, 2000);
      } catch {
        // Clipboard can be blocked; the address bar still holds the link.
      }
    });
  } else {
    copyBtn.hidden = true;
  }

  writeRaw(loadInitial());
  update(false);
}

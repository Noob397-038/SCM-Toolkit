// Freight Planner: page logic. Calculations live in calc.js.
import { CONTAINERS, CONTAINER_IDS, DEFAULT_RATES, DEFAULT_LINE, validate, oversize, compare, INCOTERMS, INCOTERM_LEGS } from "./calc.js";
import { buildFreightSteps } from "./steps.js";
import { renderSteps } from "../../js/core/steps.js";

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const RATE_KEYS = Object.keys(DEFAULT_RATES);
const EXTRA = ["value", "currency"];
const DEFAULTS = {};
[...RATE_KEYS, ...EXTRA].forEach(k => { DEFAULTS[k] = $(k).value; });
const newLines = () => [{ ...DEFAULT_LINE }];
let lines = newLines();
let last = null;

/* ---------- formatting ---------- */
const sym = () => $("currency").value;
const num = (n, d = 0) => isFinite(n) ? n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }) : "-";
const money = n => isFinite(n) ? (n < 0 ? "-" : "") + sym() + num(Math.abs(n), Math.abs(n) >= 100 ? 0 : 2) : "-";
const kgText = n => n >= 10000 ? num(n / 1000, 1) + " t" : num(n) + " kg";

/* ---------- inputs ---------- */
function readRates() {
  const r = {};
  RATE_KEYS.forEach(k => { const v = parseFloat($(k).value); r[k] = isNaN(v) ? NaN : v; });
  return r;
}
const readValue = () => { const v = parseFloat($("value").value); return isNaN(v) ? 0 : Math.max(0, v); };

function renderLineInputs() {
  $("lines").innerHTML = lines.map((x, i) => `
    <div class="line" data-line="${i}">
      <div class="line-h">
        <label>Product name<input data-i="${i}" data-k="name" type="text" maxlength="40" value="${esc(x.name)}"></label>
        <button type="button" class="x ghost" data-rm="${i}" aria-label="Remove ${esc(x.name || "line " + (i + 1))}" ${lines.length <= 1 ? "disabled" : ""}>Remove</button>
      </div>
      <div class="pair">
        <label>Cartons<input data-i="${i}" data-k="cartons" type="number" inputmode="decimal" min="1" step="any" value="${x.cartons}"></label>
        <label>Units per carton<input data-i="${i}" data-k="units" type="number" inputmode="decimal" min="0" step="any" value="${x.units}"></label>
      </div>
      <div class="trio">
        <label>Length cm<input data-i="${i}" data-k="l" type="number" inputmode="decimal" min="1" step="any" value="${x.l}"></label>
        <label>Width cm<input data-i="${i}" data-k="w" type="number" inputmode="decimal" min="1" step="any" value="${x.w}"></label>
        <label>Height cm<input data-i="${i}" data-k="h" type="number" inputmode="decimal" min="1" step="any" value="${x.h}"></label>
      </div>
      <label>Weight per carton <span class="unit">kg, packed</span><input data-i="${i}" data-k="kg" type="number" inputmode="decimal" min="0" step="any" value="${x.kg}"></label>
    </div>`).join("");
}

function showErrors(list) {
  const box = $("errors");
  box.hidden = list.length === 0;
  box.innerHTML = list.length ? "<b>Check these inputs:</b><ul>" + list.map(e => `<li>${esc(e)}</li>`).join("") + "</ul>" : "";
}

/* ---------- render ---------- */
function render() {
  const r = readRates(), value = readValue();
  const errs = validate(lines, r);
  showErrors(errs);
  $("out").hidden = errs.length > 0;
  if (errs.length) { last = null; return; }

  const c = compare(lines, r, value);
  last = { c, r, value };
  const t = c.totals;
  const row = k => c.rows.find(x => x.key === k);
  const cheap = row(c.cheapest[0]), fast = row(c.fastest[0]);

  let ans = `Cheapest: <b>${esc(cheap.label)}</b>, ${esc(cheap.detail)}, about <b>${money(value > 0 ? cheap.total : cheap.freight)}</b>${value > 0 ? " including cost of money in transit" : ""}.`;
  if (fast.key !== cheap.key) {
    const extra = (value > 0 ? fast.total - cheap.total : fast.freight - cheap.freight);
    ans += ` Fastest is ${esc(fast.label.toLowerCase())} at ${num(fast.days)} days (against ${num(cheap.days)}), for ${money(extra)} more.`;
  }
  $("answerText").innerHTML = ans;

  const warn = [];
  const over = oversize(lines);
  if (over.length) {
    const byName = {};
    over.forEach(o => { (byName[o.name] = byName[o.name] || []).push(CONTAINERS[o.container].name); });
    Object.entries(byName).forEach(([n, cs]) => warn.push(`Cartons of "${esc(n)}" do not fit inside a ${cs.join(", ")} container, turned any way. Check the carton size.`));
  }
  const fl = c.single.find(s => s.limit === "weight");
  if (fl && c.single.every(s => s.limit === "weight")) warn.push("Weight, not volume, sets the number of containers. The cargo is dense, so containers will be well under full by volume.");
  if (t.cbm < c.lclBreakeven * 0.5 && cheap.key === "fcl") warn.push("This is a small shipment for full containers. Check that the LCL rate you entered is right.");
  $("warnBox").hidden = !warn.length;
  $("warnBox").innerHTML = warn.join("<br>");

  const tile = (l, v, s) => `<div class="tile"><span class="l">${l}</span><span class="v">${v}</span><span class="s">${s}</span></div>`;
  $("tiles").innerHTML =
    tile("Cartons", num(t.cartons), t.units > 0 ? `${num(t.units)} units` : "&nbsp;") +
    tile("Volume", num(t.cbm, 1) + " CBM", `${num(t.cbm / Math.max(1, t.cartons) * 1000, 0)} litres a carton`) +
    tile("Weight", kgText(t.kg), `${num(t.kg / t.cartons, 1)} kg a carton`) +
    tile("Density", num(t.kg / t.cbm, 0), "kg per CBM, " + (t.kg / t.cbm > r.airVolFactor ? "air is charged on weight" : "air is charged on volume"));

  // mode table
  const showFin = value > 0;
  const badge = k => (c.cheapest.includes(k) ? '<span class="badge cheap">cheapest</span>' : "") + (c.fastest.includes(k) ? '<span class="badge fast">fastest</span>' : "") + (c.greenest.includes(k) ? '<span class="badge green">lowest CO2</span>' : "");
  $("modeTable").innerHTML = `<thead><tr><th>Mode</th><th>Freight</th>${showFin ? "<th>Money in transit</th><th>Total</th>" : ""}<th>Days</th><th>CO2 (kg)</th><th>Per kg</th><th>Per unit</th></tr></thead><tbody>` +
    c.rows.map(x => `<tr><td><span class="mode-name">${esc(x.label)}</span><span class="sub">${esc(x.detail)}</span>${badge(x.key)}</td><td>${money(x.freight)}</td>${showFin ? `<td>${money(x.finance)}</td><td><b>${money(x.total)}</b></td>` : ""}<td>${num(x.days)}</td><td>${num(x.co2)}</td><td>${money(x.perKg)}</td><td>${x.perUnit == null ? "-" : money(x.perUnit)}</td></tr>`).join("") + "</tbody>";

  const maxT = Math.max(...c.rows.map(x => showFin ? x.total : x.freight));
  $("bars").innerHTML = c.rows.map(x => {
    const f = x.freight / maxT * 100, m = showFin ? x.finance / maxT * 100 : 0;
    return `<div class="hbar"><span>${esc(x.label.replace(/ \(.*\)/, ""))}</span><span class="track" role="img" aria-label="${esc(x.label)}: ${money(showFin ? x.total : x.freight)}"><span class="seg" style="width:${f}%;background:#B4451F"></span><span class="seg" style="width:${m}%;background:#8C6A24"></span></span><span class="val">${money(showFin ? x.total : x.freight)}</span></div>`;
  }).join("");
  $("breakeven").textContent = `LCL stays cheaper than a 20 ft container up to about ${num(c.lclBreakeven, 1)} CBM at these rates. Your cargo is ${num(t.cbm, 1)} CBM.`;

  // container fit
  const mix = c.fcl;
  const mixRawVol = mix.c20 * CONTAINERS.c20.volume + mix.c40 * CONTAINERS.c40.volume + mix.c40hc * CONTAINERS.c40hc.volume;
  const mixKgCap = mix.c20 * CONTAINERS.c20.payload + mix.c40 * CONTAINERS.c40.payload + mix.c40hc * CONTAINERS.c40hc.payload;
  const bestSingle = Math.min(...c.single.map(s => s.cost));
  const mixLabel = [mix.c40hc && `${mix.c40hc} x 40 ft HC`, mix.c40 && `${mix.c40} x 40 ft`, mix.c20 && `${mix.c20} x 20 ft`].filter(Boolean).join(" + ");
  const limitText = s => s.limit === "both" ? "volume and weight" : s.limit;
  $("fitTable").innerHTML = `<thead><tr><th>Option</th><th>Containers</th><th>Decided by</th><th>Volume use</th><th>Weight use</th><th>Spare cartons</th><th>Cost</th></tr></thead><tbody>` +
    c.single.map(s => `<tr><td>${s.name}</td><td>${s.n}</td><td>${limitText(s)}</td><td>${num(s.volumePct, 0)} %</td><td>${num(s.weightPct, 0)} %</td><td>${num(s.spareCartons)}</td><td>${money(s.cost)}</td></tr>`).join("") +
    `<tr class="best"><td>Cheapest mix<span class="sub">${esc(mixLabel)}</span></td><td>${mix.count}</td><td>${mix.cost < bestSingle - 1e-9 ? "lowest price" : "same as best single"}</td><td>${num(t.cbm / mixRawVol * 100, 0)} %</td><td>${num(t.kg / mixKgCap * 100, 0)} %</td><td>-</td><td>${money(mix.cost)}</td></tr></tbody>`;

  const meter = (label, vp, wp) => `<div class="meter"><span>${esc(label)}</span><div class="bars">
      <div class="bar"><span class="track"><span class="fill ${vp > 100 ? "over" : ""}" style="width:${Math.min(100, vp)}%"></span></span><small>${num(vp, 0)}% vol</small></div>
      <div class="bar"><span class="track"><span class="fill w ${wp > 100 ? "over" : ""}" style="width:${Math.min(100, wp)}%"></span></span><small>${num(wp, 0)}% kg</small></div></div></div>`;
  $("meters").innerHTML = c.single.map(s => meter(`${s.n} x ${s.name}`, s.volumePct, s.weightPct)).join("") + meter("Cheapest mix: " + mixLabel, t.cbm / mixRawVol * 100, t.kg / mixKgCap * 100);

  renderSteps($("working"), buildFreightSteps(lines, r, value), { open: !!$("working").querySelector("details[open]") });
  saveState();
}

/* ---------- incoterms ---------- */
function renderIncoterms() {
  const cell = v => v === "S" ? '<span class="chip S">Seller</span>' : v === "B" ? '<span class="chip B">Buyer</span>' : '<span class="chip N">-</span>';
  $("incoTable").innerHTML = `<thead><tr><th>Leg</th>${INCOTERMS.map(t => `<th>${t.code}<span class="sub">${esc(t.name)}</span></th>`).join("")}</tr></thead><tbody>` +
    INCOTERM_LEGS.map((l, i) => `<tr><td>${esc(l)}</td>${INCOTERMS.map(t => `<td>${cell(t.legs[i])}</td>`).join("")}</tr>`).join("") +
    `<tr class="meta"><td>Transport</td>${INCOTERMS.map(t => `<td>${t.any ? "Any mode" : "Sea only"}</td>`).join("")}</tr></tbody>`;
  $("incoCards").innerHTML = INCOTERMS.map(t => `<div class="card"><h3>${t.code} <span class="unit">${esc(t.name)}</span></h3><p><b>${t.any ? "Any mode" : "Sea only"}.</b> ${esc(t.note)}</p><p><b>Risk passes:</b> ${esc(t.risk.charAt(0).toLowerCase() + t.risk.slice(1))}</p></div>`).join("");
}

/* ---------- export, share ---------- */
const round = (n, d) => Math.round(n * 10 ** d) / 10 ** d;
const toCsv = rows => rows.map(r => r.map(c => { const s = String(c); return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(",")).join("\r\n");
function download(name, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff" + text], { type: "text/csv;charset=utf-8" }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function exportCsv() {
  if (!last) return;
  const { c, value } = last, t = c.totals;
  download("freight-plan.csv", toCsv([
    ["Freight plan"], [],
    ["Cargo", "Cartons", "Length cm", "Width cm", "Height cm", "kg per carton", "Units per carton"],
    ...lines.map(x => [x.name, x.cartons, x.l, x.w, x.h, x.kg, x.units]), [],
    ["Totals", "Value"], ["Cartons", t.cartons], ["Volume CBM", round(t.cbm, 3)], ["Weight kg", round(t.kg, 1)], ["Units", t.units], ["Value of goods", value], [],
    ["Mode", "Freight", "Cost of money in transit", "Total", "Days", "CO2e kg", "Detail"],
    ...c.rows.map(x => [x.label, round(x.freight, 2), round(x.finance, 2), round(x.total, 2), x.days, round(x.co2, 0), x.detail]), [],
    ["Container option", "Containers", "Decided by", "Volume use %", "Weight use %", "Cost"],
    ...c.single.map(s => [s.name, s.n, s.limit, round(s.volumePct, 1), round(s.weightPct, 1), s.cost]),
    ["Cheapest mix", c.fcl.count, "", "", "", c.fcl.cost],
  ]));
}

const FIELD_KEYS = [...RATE_KEYS, ...EXTRA];
function saveState() {
  const q = new URLSearchParams();
  FIELD_KEYS.forEach(k => { if ($(k).value !== DEFAULTS[k]) q.set(k, $(k).value); });
  if (JSON.stringify(lines) !== JSON.stringify(newLines())) q.set("lines", JSON.stringify(lines));
  const h = q.toString();
  history.replaceState(null, "", h ? "#" + h : location.pathname + location.search);
}
function loadState() {
  const q = new URLSearchParams(location.hash.slice(1));
  FIELD_KEYS.forEach(k => { if (q.has(k)) $(k).value = q.get(k); });
  if (q.has("lines")) {
    try {
      const L = JSON.parse(q.get("lines"));
      if (Array.isArray(L) && L.length && L.length <= 30) lines = L.map(x => ({
        name: String(x.name ?? "").slice(0, 40), cartons: +x.cartons, l: +x.l, w: +x.w, h: +x.h, kg: +x.kg, units: +x.units || 0,
      }));
    } catch { /* ignore a damaged link */ }
  }
}

/* ---------- tabs ---------- */
function selectTab(id) {
  document.querySelectorAll('[role="tab"]').forEach(t => {
    const on = t.id === id;
    t.setAttribute("aria-selected", on); t.tabIndex = on ? 0 : -1;
    $(t.getAttribute("aria-controls")).hidden = !on;
  });
}
function initTabs() {
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => selectTab(t.id));
    t.addEventListener("keydown", e => {
      let j = null;
      if (e.key === "ArrowRight") j = (i + 1) % tabs.length;
      else if (e.key === "ArrowLeft") j = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === "Home") j = 0; else if (e.key === "End") j = tabs.length - 1;
      if (j != null) { e.preventDefault(); tabs[j].focus(); selectTab(tabs[j].id); }
    });
  });
}

/* ---------- wiring ---------- */
function init() {
  loadState();
  initTabs();
  renderLineInputs();
  renderIncoterms();
  [...RATE_KEYS, ...EXTRA].forEach(k => $(k).addEventListener("input", render));
  $("form").addEventListener("submit", e => e.preventDefault());
  $("lines").addEventListener("input", e => {
    const el = e.target; if (el.dataset.k == null) return;
    const x = lines[+el.dataset.i];
    x[el.dataset.k] = el.dataset.k === "name" ? el.value : parseFloat(el.value);
    render();
  });
  $("lines").addEventListener("click", e => {
    const b = e.target.closest("[data-rm]"); if (!b || lines.length <= 1) return;
    lines.splice(+b.dataset.rm, 1); renderLineInputs(); render();
  });
  $("btnAddLine").addEventListener("click", () => {
    lines.push({ ...DEFAULT_LINE, name: `Product ${String.fromCharCode(65 + Math.min(lines.length, 25))}`, cartons: 100 });
    renderLineInputs(); render();
    const last = $("lines").lastElementChild; if (last) last.querySelector("input").focus();
  });
  $("btnReset").addEventListener("click", () => {
    FIELD_KEYS.forEach(k => { $(k).value = DEFAULTS[k]; });
    lines = newLines(); renderLineInputs(); render();
  });
  $("btnCsv").addEventListener("click", exportCsv);
  $("btnPrint").addEventListener("click", () => window.print());
  $("btnCopy").addEventListener("click", async e => {
    const b = e.currentTarget, old = b.textContent;
    try { await navigator.clipboard.writeText(location.href); b.textContent = "Link copied"; }
    catch { b.textContent = "Copy the address bar"; }
    setTimeout(() => { b.textContent = old; }, 1800);
  });
  // open the rates box when a link brings changed rates
  if (RATE_KEYS.some(k => $(k).value !== DEFAULTS[k])) $("ratesBox").open = true;
  render();
}
init();

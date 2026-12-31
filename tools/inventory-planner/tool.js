// Inventory Planner: page logic. Calculations live in calc.js, charts in charts.js.
import { planItem, validateItem, costCurve, sawtooth, priceBreaks, parseItems, abcAnalysis } from "./calc.js";
import { buildInventorySteps } from "./steps.js";
import { renderSteps } from "../../js/core/steps.js";
import { costChart, sawChart, paretoChart } from "./charts.js";

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

const FIELDS = ["annualDemand", "orderCost", "unitCost", "holdingMode", "holdingRate", "holdingAmount", "leadTimeDays", "leadTimeStdDays", "demandStdDaily", "serviceLevel", "workingDays", "currentQty", "currency"];
const DEFAULTS = {};
FIELDS.forEach(f => { DEFAULTS[f] = $(f).value; });

const SAMPLE_ABC = `Item,Annual demand,Unit cost
Hydraulic pump,120,640
Control valve,340,185
Bearing set,2200,22
Drive belt,1800,14
Filter cartridge,5200,9.5
Hose assembly,900,31
Gasket kit,3100,6.2
Fastener pack,24000,0.85
Lubricant 5L,1500,18
Label roll,800,4.5
Safety gloves,6000,1.6
Cable ties,30000,0.05`;

let tiers = [{ minQty: 1, unitCost: 25 }, { minQty: 1000, unitCost: 24 }, { minQty: 2500, unitCost: 23.2 }];

/* ---------- formatting ---------- */
const sym = () => $("currency").value;
const num = (n, d = 0) => isFinite(n) ? n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }) : "-";
function money(n, compactMode = false) {
  if (!isFinite(n)) return "-";
  const a = Math.abs(n);
  if (compactMode && a < 1000) return (n < 0 ? "-" : "") + sym() + Math.round(a);
  if (compactMode && a >= 1000) return sym() + (a >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M" : (n / 1e3).toFixed(a >= 1e4 ? 0 : 1).replace(/\.0$/, "") + "k");
  return (n < 0 ? "-" : "") + sym() + num(a, a >= 100 ? 0 : 2);
}
const chartSize = el => { const w = Math.max(300, Math.min(760, Math.round(el.clientWidth || 640))); return { w, h: w < 480 ? 290 : 320 }; };
const pct = (n, d = 1) => num(n, d) + " %";

/* ---------- reading inputs ---------- */
function readParams() {
  const v = id => { const x = parseFloat($(id).value); return isNaN(x) ? NaN : x; };
  const cq = $("currentQty").value.trim();
  return {
    annualDemand: v("annualDemand"), orderCost: v("orderCost"), unitCost: v("unitCost"),
    holdingMode: $("holdingMode").value, holdingRate: v("holdingRate"), holdingAmount: v("holdingAmount"),
    leadTimeDays: v("leadTimeDays"), leadTimeStdDays: v("leadTimeStdDays"), demandStdDaily: v("demandStdDaily"),
    serviceLevel: v("serviceLevel"), workingDays: v("workingDays"),
    currentQty: cq === "" ? "" : parseFloat(cq),
  };
}

function showErrors(box, list) {
  if (!list.length) { box.hidden = true; box.innerHTML = ""; return; }
  box.hidden = false;
  box.innerHTML = "<b>Check these inputs:</b><ul>" + list.map(e => `<li>${esc(e)}</li>`).join("") + "</ul>";
}

/* ---------- item planner ---------- */
let lastPlan = null, lastParams = null;

function renderItem() {
  const p = readParams();
  $("rateWrap").hidden = p.holdingMode === "amount";
  $("amountWrap").hidden = p.holdingMode !== "amount";
  const errs = validateItem(p);
  showErrors($("errors"), errs);
  $("out").hidden = errs.length > 0;
  if (errs.length) { lastPlan = null; renderBreaks(); return; }

  const r = planItem(p);
  lastPlan = r; lastParams = p;
  const Q = Math.round(r.eoq), R = Math.round(r.rop);
  const every = r.cycleDays;
  $("answerText").innerHTML = `Order <b>${num(Q)}</b> units each time stock falls to <b>${num(R)}</b>. That is about ${num(r.ordersPerYear, 1)} orders a year, one every ${num(every, every < 10 ? 1 : 0)} days.`;

  const warn = [];
  if (r.overlappingOrders) warn.push(`Demand during the lead time (${num(r.leadDemand)} units) is more than one order quantity, so several orders will be on the way at once. Compare the reorder point with stock on hand <i>plus</i> stock on order.`);
  if (p.serviceLevel >= 99.9) warn.push("A service level this high needs very large safety stock. Check that it is really what you need.");
  $("warnBox").hidden = !warn.length;
  $("warnBox").innerHTML = warn.join("<br>");

  const tile = (l, v, s, hi) => `<div class="tile${hi ? " hi" : ""}"><span class="l">${l}</span><span class="v">${v}</span><span class="s">${s}</span></div>`;
  $("tiles").innerHTML =
    tile("Order quantity", num(Q), "units per order (EOQ)", true) +
    tile("Reorder point", num(R), "units, order when stock reaches this", true) +
    tile("Safety stock", num(r.safetyStock), `units, z = ${num(r.z, 2)}`) +
    tile("Orders a year", num(r.ordersPerYear, 1), `every ${num(r.cycleDays, 0)} days`) +
    tile("Average stock", num(r.avgInventory), `peak ${num(r.maxInventory)} units`) +
    tile("Fill rate", pct(r.fillRate * 100), `${num(r.stockoutsPerYear, 1)} stockout cycles a year`);

  const c = r.costs;
  let rows = `<thead><tr><th>Cost line</th><th>Per year</th><th>Share</th></tr></thead><tbody>
    <tr><td>Ordering (${num(r.ordersPerYear, 1)} orders)</td><td>${money(c.ordering)}</td><td>${num(c.ordering / c.total * 100, 1)} %</td></tr>
    <tr><td>Holding stock (average ${num(r.avgInventory)} units)</td><td>${money(c.holding)}</td><td>${num(c.holding / c.total * 100, 1)} %</td></tr>
    <tr><td>Buying the goods</td><td>${money(c.purchase)}</td><td>${num(c.purchase / c.total * 100, 1)} %</td></tr>
    <tr class="tot"><td>Total</td><td>${money(c.total)}</td><td>100 %</td></tr></tbody>`;
  $("costTable").innerHTML = rows;

  const note = $("curNote");
  if (r.current) {
    const x = r.current;
    note.hidden = false;
    if (Math.abs(x.extra) < 0.005 * c.total) { note.className = "pill good"; note.textContent = `Your ${num(x.qty)} is close to the best quantity`; }
    else if (x.extra > 0) { note.className = "pill bad"; note.textContent = `Ordering ${num(x.qty)} costs ${money(x.extra)} more a year (${num(x.extraPct, 1)} %)`; }
    else { note.className = "pill good"; note.textContent = `Ordering ${num(x.qty)} is ${money(-x.extra)} cheaper a year`; }
  } else note.hidden = true;

  $("chartCost").innerHTML = costChart(costCurve(p, r, 70), r, money, r.current ? r.current.qty : null, chartSize($("chartCost")));
  $("chartSaw").innerHTML = sawChart(sawtooth(r, r.eoq, 3), r, r.eoq, chartSize($("chartSaw")));

  const levels = [90, 95, 97.5, 99, 99.5];
  if (!levels.includes(p.serviceLevel)) levels.push(p.serviceLevel);
  levels.sort((a, b) => a - b);
  const base = r.costs.holding;
  $("sensTable").innerHTML = `<thead><tr><th>Service level</th><th>Safety stock</th><th>Reorder point</th><th>Fill rate</th><th>Holding cost</th></tr></thead><tbody>` +
    levels.map(s => {
      const q = planItem({ ...p, serviceLevel: s });
      return `<tr class="${s === p.serviceLevel ? "best" : ""}"><td>${num(s, s % 1 ? 1 : 0)} %</td><td>${num(q.safetyStock)}</td><td>${num(q.rop)}</td><td>${num(q.fillRate * 100, 2)} %</td><td>${money(q.costs.holding)}</td></tr>`;
    }).join("") + "</tbody>";

  renderSteps($("working"), buildInventorySteps(p, r), { open: !!$("working").querySelector("details[open]") });
  renderBreaks();
  saveState();
}

/* ---------- price breaks ---------- */
function renderTierRows() {
  $("tierRows").innerHTML = tiers.map((t, i) => `
    <div class="tier">
      <label>Minimum order qty<input data-i="${i}" data-k="minQty" type="number" inputmode="decimal" min="1" step="any" value="${t.minQty}"></label>
      <label>Unit price<input data-i="${i}" data-k="unitCost" type="number" inputmode="decimal" min="0" step="any" value="${t.unitCost}"></label>
      <button type="button" class="x ghost" data-rm="${i}" aria-label="Remove price break ${i + 1}" ${tiers.length <= 1 ? "disabled" : ""}>Remove</button>
    </div>`).join("");
}

function renderBreaks() {
  const p = readParams();
  const errs = [];
  if (!(p.annualDemand > 0)) errs.push("Annual demand must be above zero (Item planner tab).");
  if (!(p.orderCost > 0)) errs.push("Cost per order must be above zero (Item planner tab).");
  if (p.holdingMode === "amount") errs.push("Price breaks need the holding cost as a % of unit cost, because the price changes. Switch it on the Item planner tab.");
  else if (!(p.holdingRate > 0)) errs.push("Holding rate must be above zero.");
  if (tiers.some(t => !(t.minQty >= 1) || !(t.unitCost > 0))) errs.push("Each price break needs a minimum quantity of 1 or more and a price above zero.");
  if (new Set(tiers.map(t => Math.floor(t.minQty))).size !== tiers.length) errs.push("Two price breaks have the same minimum quantity.");
  $("breakBase").textContent = `Using ${num(p.annualDemand)} units a year, ${money(p.orderCost)} per order, holding ${num(p.holdingRate, 1)} % of price.`;
  showErrors($("breakErrors"), errs);
  $("breakOut").hidden = errs.length > 0;
  if (errs.length) return;

  const r = priceBreaks(p, tiers);
  const best = r.rows[r.best];
  const first = r.rows[0];
  const save = first.total - best.total;
  let html = `<div class="card answer"><p class="eyebrow">Best choice</p><p class="answer-text">Buy <b>${num(Math.ceil(best.qty))}</b> units at <b>${money(best.unitCost)}</b>. ${r.best === 0 ? "The lowest quantity price is already the cheapest overall." : `That saves ${money(save)} a year against the ${money(first.unitCost)} price.`}</p></div>`;
  html += `<div class="card"><h2>Compared</h2><div class="tbl-wrap"><table class="tbl"><thead><tr><th>From</th><th>Price</th><th>Order qty</th><th>Ordering</th><th>Holding</th><th>Goods</th><th>Total</th><th>vs best</th></tr></thead><tbody>` +
    r.rows.map(x => `<tr class="${x.best ? "best" : ""}"><td>${num(x.minQty)}</td><td>${money(x.unitCost)}</td><td>${num(Math.ceil(x.qty))}</td><td>${money(x.ordering)}</td><td>${money(x.holdingCost)}</td><td>${money(x.purchase)}</td><td>${money(x.total)}</td><td>${x.best ? "best" : "+" + money(x.vsBest)}</td></tr>`).join("") +
    `</tbody></table></div><p class="caption">For each price, the order quantity is the EOQ at that price, raised to the minimum if it falls short. Safety stock is left out because it is the same at every price.</p></div>`;
  $("breakOut").innerHTML = html;
}

/* ---------- ABC ---------- */
function renderAbc() {
  const { items, errors } = parseItems($("abcText").value);
  const aCut = parseFloat($("aCut").value), bCut = parseFloat($("bCut").value);
  const errs = errors.slice(0, 6);
  if (errors.length > 6) errs.push(`...and ${errors.length - 6} more lines.`);
  if (!(aCut > 0 && aCut < bCut && bCut <= 100)) errs.push("Class A limit must be below class B limit, and B at most 100.");
  if (!items.length && !errors.length) errs.push("Add at least one item.");
  showErrors($("abcErrors"), errs);
  if (!items.length || !(aCut > 0 && aCut < bCut && bCut <= 100)) { $("abcOut").innerHTML = ""; return; }

  const r = abcAnalysis(items, aCut, bCut);
  if (!(r.total > 0)) { showErrors($("abcErrors"), ["All items have zero yearly value."]); $("abcOut").innerHTML = ""; return; }
  const s = r.summary;
  const tile = (c, label) => `<div class="tile"><span class="l"><span class="cls ${c}">${c}</span> ${label}</span><span class="v">${num(s[c].count)} item${s[c].count === 1 ? "" : "s"}</span><span class="s">${num(s[c].countPct, 0)} % of items, ${num(s[c].valuePct, 0)} % of value</span></div>`;
  let html = `<div class="card answer"><p class="eyebrow">Result</p><p class="answer-text">${num(s.A.countPct, 0)} % of your items (<b>${s.A.count}</b>) carry ${num(s.A.valuePct, 0)} % of the yearly value. Count and control these closely.</p></div>`;
  html += `<div class="tiles">${tile("A", "tight control")}${tile("B", "normal control")}${tile("C", "simple rules")}</div>`;
  html += `<div class="card"><h2>Pareto chart</h2><div class="chart-box">${paretoChart(r.rows, aCut, bCut, chartSize($("abcOut")))}</div><p class="caption">Bars show each item's share of yearly value, tallest first. The line is the running total. Dotted lines mark the class limits.</p></div>`;
  html += `<div class="card"><div class="card-h"><h2>Ranked items</h2><button type="button" class="ghost" id="btnAbcCsv">Download CSV</button></div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th class="l2">Item</th><th>Demand</th><th>Unit cost</th><th>Yearly value</th><th>Share</th><th>Running</th><th>Class</th></tr></thead><tbody>` +
    r.rows.map(x => `<tr><td>${x.rank}</td><td class="l2">${esc(x.name)}</td><td>${num(x.annualDemand)}</td><td>${money(x.unitCost)}</td><td>${money(x.value)}</td><td>${num(x.share, 1)} %</td><td>${num(x.cumulative, 1)} %</td><td><span class="cls ${x.class}">${x.class}</span></td></tr>`).join("") +
    `</tbody></table></div></div>`;
  $("abcOut").innerHTML = html;
  const btn = $("btnAbcCsv");
  if (btn) btn.onclick = () => download("abc-analysis.csv", toCsv([["Rank", "Item", "Annual demand", "Unit cost", "Yearly value", "Share %", "Cumulative %", "Class"], ...r.rows.map(x => [x.rank, x.name, x.annualDemand, x.unitCost, round(x.value, 2), round(x.share, 2), round(x.cumulative, 2), x.class])]));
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
function exportItemCsv() {
  if (!lastPlan) return;
  const p = lastParams, r = lastPlan;
  download("inventory-plan.csv", toCsv([
    ["Inventory plan"], [],
    ["Input", "Value"],
    ["Annual demand (units)", p.annualDemand], ["Cost per order", p.orderCost], ["Unit cost", p.unitCost],
    ["Holding cost per unit per year", round(r.holding, 4)], ["Lead time (days)", p.leadTimeDays], ["Lead time std dev (days)", p.leadTimeStdDays],
    ["Daily demand std dev (units)", p.demandStdDaily], ["Service level %", p.serviceLevel], ["Days per year", p.workingDays], [],
    ["Result", "Value"],
    ["Economic order quantity", round(r.eoq, 2)], ["Reorder point", round(r.rop, 2)], ["Safety stock", round(r.safetyStock, 2)], ["z score", round(r.z, 4)],
    ["Orders per year", round(r.ordersPerYear, 2)], ["Days between orders", round(r.cycleDays, 1)], ["Average stock", round(r.avgInventory, 2)],
    ["Fill rate %", round(r.fillRate * 100, 3)], ["Ordering cost per year", round(r.costs.ordering, 2)], ["Holding cost per year", round(r.costs.holding, 2)],
    ["Purchase cost per year", round(r.costs.purchase, 2)], ["Total cost per year", round(r.costs.total, 2)],
  ]));
}

/* ---------- state in the URL ---------- */
function saveState() {
  const q = new URLSearchParams();
  FIELDS.forEach(f => { if ($(f).value !== DEFAULTS[f]) q.set(f, $(f).value); });
  const h = q.toString();
  history.replaceState(null, "", h ? "#" + h : location.pathname + location.search);
}
function loadState() {
  const q = new URLSearchParams(location.hash.slice(1));
  FIELDS.forEach(f => { if (q.has(f)) $(f).value = q.get(f); });
}

/* ---------- tabs ---------- */
function selectTab(id) {
  document.querySelectorAll('[role="tab"]').forEach(t => {
    const on = t.id === id;
    t.setAttribute("aria-selected", on); t.tabIndex = on ? 0 : -1;
    $(t.getAttribute("aria-controls")).hidden = !on;
  });
  if (id === "tab-abc") renderAbc();      // chart width is only known once the panel is visible
  if (id === "tab-item" && lastPlan) renderItem();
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
  FIELDS.forEach(f => $(f).addEventListener("input", renderItem));
  $("itemForm").addEventListener("submit", e => e.preventDefault());
  $("btnReset").addEventListener("click", () => { FIELDS.forEach(f => { $(f).value = DEFAULTS[f]; }); tiers = [{ minQty: 1, unitCost: 25 }, { minQty: 1000, unitCost: 24 }, { minQty: 2500, unitCost: 23.2 }]; renderTierRows(); renderItem(); });
  $("btnCsv").addEventListener("click", exportItemCsv);
  $("btnPrint").addEventListener("click", () => window.print());
  $("btnCopy").addEventListener("click", async e => {
    const b = e.currentTarget, old = b.textContent;
    try { await navigator.clipboard.writeText(location.href); b.textContent = "Link copied"; }
    catch { b.textContent = "Copy the address bar"; }
    setTimeout(() => { b.textContent = old; }, 1800);
  });

  renderTierRows();
  $("tierRows").addEventListener("input", e => {
    const el = e.target; if (!el.dataset.k) return;
    tiers[+el.dataset.i][el.dataset.k] = parseFloat(el.value);
    renderBreaks();
  });
  $("tierRows").addEventListener("click", e => {
    const b = e.target.closest("[data-rm]"); if (!b || tiers.length <= 1) return;
    tiers.splice(+b.dataset.rm, 1); renderTierRows(); renderBreaks();
  });
  $("btnAddTier").addEventListener("click", () => {
    const last = tiers.reduce((m, t) => Math.max(m, t.minQty || 0), 0);
    tiers.push({ minQty: last ? last * 2 : 1000, unitCost: Math.round((tiers[tiers.length - 1].unitCost || 1) * 0.97 * 100) / 100 });
    renderTierRows(); renderBreaks();
  });

  $("abcText").value = SAMPLE_ABC;
  ["abcText", "aCut", "bCut"].forEach(id => $(id).addEventListener("input", renderAbc));
  $("btnAbcSample").addEventListener("click", () => { $("abcText").value = SAMPLE_ABC; renderAbc(); });
  $("abcFile").addEventListener("change", async e => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 2e6) { showErrors($("abcErrors"), ["That file is over 2 MB. Use a smaller list."]); return; }
    $("abcText").value = await f.text(); renderAbc();
  });

  renderItem();
  renderAbc();
  let rt, lastW = innerWidth;
  addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { if (innerWidth !== lastW) { lastW = innerWidth; renderItem(); renderAbc(); } }, 150); });
}
init();

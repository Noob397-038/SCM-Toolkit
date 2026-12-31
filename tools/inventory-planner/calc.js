// Inventory Planner: pure calculation functions. No DOM, no dependencies, tested with `npm test`.

/** Standard normal probability density. */
export function pdf(z) {
  return Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
}

/** Standard normal cumulative distribution (Abramowitz and Stegun 7.1.26 via erf, error below 1.5e-7). */
export function cdf(z) {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const poly = ((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592;
  const erf = 1 - poly * t * Math.exp(-x * x);
  return z >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf);
}

/** z-score for a cycle service level p (0 < p < 1), Acklam's inverse normal approximation (relative error about 1e-9). */
export function zForService(p) {
  if (!(p > 0 && p < 1)) throw new RangeError("Service level must be between 0 and 1 (exclusive)");
  const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
  const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
  const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
  const d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
  const lo = 0.02425;
  let q, r;
  if (p < lo) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p <= 1 - lo) {
    q = p - 0.5; r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  q = Math.sqrt(-2 * Math.log(1 - p));
  return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
}

/** Standard normal loss function G(z) = pdf(z) - z * (1 - cdf(z)): expected shortage per unit of sigma. */
export function normalLoss(z) {
  return pdf(z) - z * (1 - cdf(z));
}

/** Holding cost per unit per year from either a % of unit cost or a fixed amount. */
export function holdingPerUnit({ holdingMode, holdingRate, holdingAmount, unitCost }) {
  return holdingMode === "amount" ? holdingAmount : (holdingRate / 100) * unitCost;
}

/** Economic order quantity. */
export function eoq(annualDemand, orderCost, holding) {
  return Math.sqrt((2 * annualDemand * orderCost) / holding);
}

/** Validate the item inputs. Returns an array of plain-language problems (empty when fine). */
export function validateItem(p) {
  const e = [];
  const pos = (v, name) => { if (!(v > 0) || !isFinite(v)) e.push(name + " must be above zero."); };
  const nn = (v, name) => { if (!(v >= 0) || !isFinite(v)) e.push(name + " cannot be negative."); };
  pos(p.annualDemand, "Annual demand");
  pos(p.orderCost, "Cost per order");
  pos(p.workingDays, "Days per year");
  nn(p.unitCost, "Unit cost");
  nn(p.leadTimeDays, "Lead time");
  nn(p.demandStdDaily, "Daily demand variation");
  nn(p.leadTimeStdDays, "Lead time variation");
  if (p.holdingMode === "amount") pos(p.holdingAmount, "Holding cost per unit");
  else { pos(p.holdingRate, "Holding rate"); if (!(p.unitCost > 0)) e.push("Unit cost must be above zero when holding is a % of cost."); }
  if (!(p.serviceLevel >= 50 && p.serviceLevel < 100)) e.push("Service level must be from 50 to 99.99 %.");
  if (p.currentQty !== "" && p.currentQty != null && !(p.currentQty > 0)) e.push("Current order quantity must be above zero, or empty.");
  return e;
}

/** Annual cost of ordering Q at a time (cycle stock + safety stock holding, ordering, purchase). */
export function annualCosts(Q, { annualDemand, orderCost, unitCost }, holding, safetyStock) {
  const ordering = (annualDemand / Q) * orderCost;
  const holdingCost = (Q / 2 + safetyStock) * holding;
  const purchase = annualDemand * unitCost;
  return { ordering, holding: holdingCost, purchase, total: ordering + holdingCost + purchase };
}

/**
 * Plan one item. Demand is in units per year, lead time in days.
 * Safety stock = z * sqrt(L * sd^2 + d^2 * sL^2), where sd is daily demand st. dev. and sL the lead time st. dev. in days.
 */
export function planItem(p) {
  const days = p.workingDays;
  const d = p.annualDemand / days;
  const H = holdingPerUnit(p);
  const Q = eoq(p.annualDemand, p.orderCost, H);
  const z = zForService(p.serviceLevel / 100);
  const sigmaLT = Math.sqrt(p.leadTimeDays * p.demandStdDaily ** 2 + d ** 2 * p.leadTimeStdDays ** 2);
  const safetyStock = z * sigmaLT;
  const leadDemand = d * p.leadTimeDays;
  const rop = leadDemand + safetyStock;
  const costs = annualCosts(Q, p, H, safetyStock);
  const shortPerCycle = sigmaLT * normalLoss(z);
  const fillRate = Math.max(0, Math.min(1, 1 - shortPerCycle / Q));
  const out = {
    dailyDemand: d, holding: H, eoq: Q, z, sigmaLT, safetyStock, leadDemand, rop,
    ordersPerYear: p.annualDemand / Q, cycleDays: days * Q / p.annualDemand,
    maxInventory: Q + safetyStock, avgInventory: Q / 2 + safetyStock,
    costs, shortPerCycle, fillRate, stockoutsPerYear: (1 - p.serviceLevel / 100) * (p.annualDemand / Q),
    overlappingOrders: leadDemand > Q,
  };
  if (p.currentQty !== "" && p.currentQty != null && p.currentQty > 0) {
    const cur = annualCosts(p.currentQty, p, H, safetyStock);
    out.current = { qty: p.currentQty, costs: cur, extra: cur.total - costs.total, extraPct: (cur.total - costs.total) / costs.total * 100 };
  }
  return out;
}

/** Points for the cost-versus-order-quantity chart. */
export function costCurve(p, plan, points = 60) {
  const H = plan.holding, lo = Math.max(1, plan.eoq * 0.2), hi = plan.eoq * 3;
  const out = [];
  for (let i = 0; i <= points; i++) {
    const Q = lo + (hi - lo) * i / points;
    const c = annualCosts(Q, p, H, plan.safetyStock);
    out.push({ Q, ordering: c.ordering, holding: c.holding, total: c.ordering + c.holding });
  }
  return out;
}

/** On-hand inventory over time (days), steady state, for `cycles` order cycles at order quantity Q. */
export function sawtooth(plan, Q = plan.eoq, cycles = 3) {
  const T = Q / plan.dailyDemand, ss = plan.safetyStock;
  const pts = [], orders = [];
  for (let k = 0; k < cycles; k++) {
    pts.push({ t: k * T, y: Q + ss }, { t: (k + 1) * T, y: ss });
  }
  for (let k = 1; k <= cycles; k++) {
    const t = k * T - plan.leadDemand / plan.dailyDemand;   // lead time in days = leadDemand / d
    if (t >= 0 && t <= cycles * T) orders.push(t);
  }
  return { points: pts, orderTimes: orders, cycleDays: T, end: cycles * T };
}

/**
 * Quantity discounts (all-units). tiers: [{ minQty, unitCost }] sorted or not. Cycle stock only (safety stock is the same for every tier).
 * For each tier the best quantity is the EOQ clamped into the tier's range; the cheapest total wins.
 */
export function priceBreaks(p, tiers) {
  const sorted = tiers.map(t => ({ minQty: Math.max(1, Math.floor(t.minQty)), unitCost: t.unitCost })).sort((a, b) => a.minQty - b.minQty);
  const rows = sorted.map((t, i) => {
    const maxQty = i + 1 < sorted.length ? sorted[i + 1].minQty - 1 : Infinity;
    const H = holdingPerUnit({ ...p, unitCost: t.unitCost });
    const raw = eoq(p.annualDemand, p.orderCost, H);
    const Q = Math.min(Math.max(raw, t.minQty), maxQty);
    const ordering = (p.annualDemand / Q) * p.orderCost, hold = (Q / 2) * H, purchase = p.annualDemand * t.unitCost;
    return { ...t, maxQty, holding: H, eoqRaw: raw, qty: Q, ordering, holdingCost: hold, purchase, total: ordering + hold + purchase };
  });
  let best = 0;
  rows.forEach((r, i) => { if (r.total < rows[best].total) best = i; });
  rows.forEach((r, i) => { r.best = i === best; r.vsBest = r.total - rows[best].total; });
  return { rows, best };
}

/** Parse pasted CSV or spreadsheet text into items: name, annual demand, unit cost. Accepts comma, semicolon or tab. */
export function parseItems(text) {
  const items = [], errors = [];
  const lines = String(text).split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  lines.forEach((line, i) => {
    const delim = line.includes("\t") ? "\t" : line.includes(";") ? ";" : ",";
    const cells = line.split(delim).map(c => c.trim().replace(/^"(.*)"$/, "$1"));
    if (cells.length < 3) { errors.push(`Line ${i + 1}: needs name, annual demand and unit cost.`); return; }
    const demand = Number(cells[1].replace(/,/g, "")), cost = Number(cells[2].replace(/,/g, ""));
    if (i === 0 && (isNaN(demand) || isNaN(cost))) return;      // header row
    if (!(demand >= 0) || !(cost >= 0) || isNaN(demand) || isNaN(cost)) { errors.push(`Line ${i + 1}: demand and cost must be numbers of zero or more.`); return; }
    items.push({ name: cells[0] || `Item ${items.length + 1}`, annualDemand: demand, unitCost: cost });
  });
  return { items, errors };
}

/** ABC (Pareto) analysis by annual usage value. A while the value before the item is under aCut %, then B under bCut %, then C. */
export function abcAnalysis(items, aCut = 80, bCut = 95) {
  const rows = items.map(it => ({ ...it, value: it.annualDemand * it.unitCost })).sort((a, b) => b.value - a.value);
  const total = rows.reduce((s, r) => s + r.value, 0);
  let before = 0;
  rows.forEach((r, i) => {
    const beforePct = total > 0 ? before / total * 100 : 100;
    r.rank = i + 1;
    r.share = total > 0 ? r.value / total * 100 : 0;
    r.class = beforePct < aCut ? "A" : beforePct < bCut ? "B" : "C";
    before += r.value;
    r.cumulative = total > 0 ? before / total * 100 : 100;
  });
  const summary = {};
  for (const c of ["A", "B", "C"]) {
    const g = rows.filter(r => r.class === c), v = g.reduce((s, r) => s + r.value, 0);
    summary[c] = { count: g.length, countPct: rows.length ? g.length / rows.length * 100 : 0, value: v, valuePct: total > 0 ? v / total * 100 : 0 };
  }
  return { rows, total, summary };
}

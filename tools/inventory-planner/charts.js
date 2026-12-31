// Inventory Planner: small hand-made SVG charts. No libraries. Every function returns an SVG string.

const COLORS = { ink: "#141312", ink2: "#4F4A43", accent: "#B4451F", teal: "#2F5560", ochre: "#8C6A24", line: "rgba(20,19,18,.18)", paper2: "#EAE3D5" };
export { COLORS };

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/** Round "nice" tick values covering [min, max]. */
export function niceTicks(min, max, count = 5) {
  if (!(max > min)) max = min + 1;
  const span = max - min, raw = span / count, mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag, step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step, out = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(Math.round(v / step) * step);
  return out;
}

const compact = n => {
  const a = Math.abs(n);
  if (a >= 1e9) return (n / 1e9).toFixed(a >= 1e10 ? 0 : 1).replace(/\.0$/, "") + "B";
  if (a >= 1e6) return (n / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, "") + "M";
  if (a >= 1e3) return (n / 1e3).toFixed(a >= 1e4 ? 0 : 1).replace(/\.0$/, "") + "k";
  return String(Math.round(n * 100) / 100);
};

/**
 * Generic line chart.
 * opts: { series:[{name,color,points:[{x,y}],dash,step}], xLabel, yLabel, fmtX, fmtY, w, h,
 *         vlines:[{x,label,color,dash}], hlines:[{y,label,color,dash}], bands:[{y0,y1,color,label}], dots:[{x,y,color,label}],
 *         yMin, desc }
 */
export function lineChart(o) {
  const W = o.w || 640, H = o.h || 320, m = { l: 58, r: 16, t: 14, b: 44 };
  const fx = o.fmtX || compact, fy = o.fmtY || compact;
  const all = o.series.flatMap(s => s.points);
  let xmin = Math.min(...all.map(p => p.x)), xmax = Math.max(...all.map(p => p.x));
  let ymin = o.yMin != null ? o.yMin : Math.min(0, ...all.map(p => p.y)), ymax = Math.max(...all.map(p => p.y), ...(o.hlines || []).map(h => h.y), ...(o.bands || []).map(b => b.y1));
  const xt = niceTicks(xmin, xmax, 6), yt = niceTicks(ymin, ymax * 1.05, 5);
  xmin = Math.min(xmin, xt[0]); xmax = Math.max(xmax, xt[xt.length - 1]);
  ymin = yt[0]; ymax = yt[yt.length - 1];
  const X = x => m.l + (x - xmin) / (xmax - xmin) * (W - m.l - m.r);
  const Y = y => H - m.b - (y - ymin) / (ymax - ymin) * (H - m.t - m.b);
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.desc || "Chart")}" class="chart" xmlns="http://www.w3.org/2000/svg">`;
  s += `<title>${esc(o.desc || "Chart")}</title>`;
  for (const t of yt) s += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(t)}" y2="${Y(t)}" stroke="${COLORS.line}"/><text x="${m.l - 8}" y="${Y(t) + 4}" text-anchor="end" class="tick">${esc(fy(t))}</text>`;
  for (const t of xt) s += `<line x1="${X(t)}" x2="${X(t)}" y1="${H - m.b}" y2="${H - m.b + 4}" stroke="${COLORS.ink2}"/><text x="${X(t)}" y="${H - m.b + 17}" text-anchor="middle" class="tick">${esc(fx(t))}</text>`;
  s += `<line x1="${m.l}" x2="${W - m.r}" y1="${H - m.b}" y2="${H - m.b}" stroke="${COLORS.ink2}"/>`;
  for (const b of o.bands || []) {
    s += `<rect x="${m.l}" y="${Y(b.y1)}" width="${W - m.l - m.r}" height="${Math.max(0, Y(b.y0) - Y(b.y1))}" fill="${b.color}" opacity=".16"/>`;
    if (b.label) s += `<text x="${W - m.r - 6}" y="${Y(b.y0) - 6}" text-anchor="end" class="note" fill="${b.color}">${esc(b.label)}</text>`;
  }
  for (const v of o.vlines || []) {
    s += `<line x1="${X(v.x)}" x2="${X(v.x)}" y1="${m.t}" y2="${H - m.b}" stroke="${v.color || COLORS.ink2}" stroke-width="1.4" ${v.dash === false ? "" : 'stroke-dasharray="4 4"'}/>`;
    if (v.label) s += `<text x="${X(v.x) + 5}" y="${m.t + 11}" class="note" fill="${v.color || COLORS.ink2}">${esc(v.label)}</text>`;
  }
  (o.hlines || []).forEach((h, i) => {
    s += `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(h.y)}" y2="${Y(h.y)}" stroke="${h.color || COLORS.accent}" stroke-width="1.6" ${h.dash === false ? "" : 'stroke-dasharray="6 4"'}/>`;
    if (h.label) s += `<text x="${W - m.r - 6}" y="${Y(h.y) - 6}" text-anchor="end" class="note" fill="${h.color || COLORS.accent}">${esc(h.label)}</text>`;
  });
  for (const se of o.series) {
    let d = "";
    se.points.forEach((p, i) => { d += (i ? "L" : "M") + X(p.x).toFixed(1) + " " + Y(p.y).toFixed(1); });
    s += `<path d="${d}" fill="none" stroke="${se.color}" stroke-width="${se.width || 2.2}" stroke-linejoin="round" ${se.dash ? `stroke-dasharray="${se.dash}"` : ""}/>`;
  }
  for (const d of o.dots || []) {
    s += `<circle cx="${X(d.x)}" cy="${Y(d.y)}" r="5" fill="${d.color || COLORS.accent}" stroke="#F3EEE4" stroke-width="2"><title>${esc(d.label || "")}</title></circle>`;
  }
  if (o.xLabel) s += `<text x="${(m.l + W - m.r) / 2}" y="${H - 6}" text-anchor="middle" class="axis">${esc(o.xLabel)}</text>`;
  if (o.yLabel) s += `<text transform="translate(14 ${(m.t + H - m.b) / 2}) rotate(-90)" text-anchor="middle" class="axis">${esc(o.yLabel)}</text>`;
  s += "</svg>";
  return s;
}

/** Cost versus order quantity chart. */
export function costChart(curve, plan, fmtMoney, currentQty, size = {}) {
  const dots = [{ x: plan.eoq, y: plan.costs.ordering + plan.costs.holding, color: COLORS.accent, label: "EOQ" }];
  const vlines = [{ x: plan.eoq, label: "EOQ " + Math.round(plan.eoq).toLocaleString("en-US"), color: COLORS.accent }];
  if (currentQty) {
    vlines.push({ x: currentQty, label: "Current " + Math.round(currentQty).toLocaleString("en-US"), color: COLORS.teal });
  }
  return lineChart({
    series: [
      { name: "Ordering", color: COLORS.teal, points: curve.map(c => ({ x: c.Q, y: c.ordering })), dash: "5 4" },
      { name: "Holding", color: COLORS.ochre, points: curve.map(c => ({ x: c.Q, y: c.holding })), dash: "5 4" },
      { name: "Total", color: COLORS.accent, points: curve.map(c => ({ x: c.Q, y: c.total })), width: 3 },
    ],
    w: size.w, h: size.h, vlines, dots, xLabel: "Order quantity (units)", yLabel: "Yearly cost (ordering + holding)",
    fmtY: v => fmtMoney(v, true), yMin: 0,
    desc: "Yearly ordering cost falls and holding cost rises as order quantity grows. Their total is lowest at the economic order quantity.",
  });
}

/** Stock-over-time chart with reorder point and safety stock band. */
export function sawChart(saw, plan, Q, size = {}) {
  const pts = [];
  // build a proper sawtooth: stock falls linearly from Q+SS to SS, then jumps back up when the order arrives
  const T = saw.cycleDays, ss = plan.safetyStock;
  const cycles = Math.round(saw.end / T);
  for (let k = 0; k < cycles; k++) { pts.push({ x: k * T, y: Q + ss }, { x: (k + 1) * T, y: ss }); }
  const vl = saw.orderTimes.map((t, i) => ({ x: t, label: i === 0 ? "order placed" : "", color: COLORS.teal }));
  return lineChart({
    series: [{ name: "On hand", color: COLORS.ink, points: pts, width: 2.4 }],
    hlines: [{ y: plan.rop, label: "Reorder point " + Math.round(plan.rop).toLocaleString("en-US"), color: COLORS.accent }],
    bands: [{ y0: 0, y1: ss, color: COLORS.ochre, label: "Safety stock" }],
    w: size.w, h: size.h, vlines: vl, xLabel: "Days", yLabel: "Units on hand", yMin: 0,
    desc: "Stock on hand falls steadily, an order is placed when it reaches the reorder point, and stock is topped up when the order arrives.",
  });
}

/** ABC Pareto: bars for each item's share, line for cumulative share. */
export function paretoChart(rows, aCut, bCut, size = {}) {
  const W = size.w || 680, H = size.h || 320, m = { l: 48, r: 62, t: 14, b: 56 };
  const n = rows.length;
  if (!n) return "";
  const bw = (W - m.l - m.r) / n;
  const maxShare = Math.max(...rows.map(r => r.share));
  const yt = niceTicks(0, maxShare * 1.1, 4), ymax = yt[yt.length - 1];
  const Yb = v => H - m.b - v / ymax * (H - m.t - m.b);
  const Yc = v => H - m.b - v / 100 * (H - m.t - m.b);
  const col = { A: COLORS.accent, B: COLORS.ochre, C: COLORS.teal };
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Pareto chart of annual usage value by item, coloured by ABC class" class="chart" xmlns="http://www.w3.org/2000/svg"><title>Pareto chart of annual usage value by item</title>`;
  for (const t of yt) s += `<line x1="${m.l}" x2="${W - m.r}" y1="${Yb(t)}" y2="${Yb(t)}" stroke="${COLORS.line}"/><text x="${m.l - 6}" y="${Yb(t) + 4}" text-anchor="end" class="tick">${t}%</text>`;
  for (const t of [0, 25, 50, 75, 100]) s += `<text x="${W - m.r + 6}" y="${Yc(t) + 4}" class="tick" fill="${COLORS.ink2}">${t}%</text>`;
  [[aCut, "A limit"], [bCut, "B limit"]].forEach(([c, l]) => {
    s += `<line x1="${m.l}" x2="${W - m.r}" y1="${Yc(c)}" y2="${Yc(c)}" stroke="${COLORS.ink2}" stroke-dasharray="3 5" opacity=".6"/>`;
    s += `<text x="${W - m.r - 4}" y="${Yc(c) + 15}" text-anchor="end" class="note" fill="${COLORS.ink2}">${l} ${c}%</text>`;
  });
  rows.forEach((r, i) => {
    const x = m.l + i * bw, h = H - m.b - Yb(r.share);
    s += `<rect x="${x + bw * 0.12}" y="${Yb(r.share)}" width="${bw * 0.76}" height="${Math.max(0, h)}" fill="${col[r.class]}"><title>${esc(r.name)}: ${r.share.toFixed(1)}% of value, class ${r.class}</title></rect>`;
    if (n <= 24) {
      const lbl = r.name.length > 9 ? r.name.slice(0, 8) + "…" : r.name;
      s += `<text transform="translate(${x + bw / 2 + 3} ${H - m.b + 10}) rotate(40)" class="tick" font-size="10">${esc(lbl)}</text>`;
    }
  });
  let d = "";
  rows.forEach((r, i) => { d += (i ? "L" : "M") + (m.l + i * bw + bw / 2).toFixed(1) + " " + Yc(r.cumulative).toFixed(1); });
  s += `<path d="${d}" fill="none" stroke="${COLORS.ink}" stroke-width="2"/>`;
  rows.forEach((r, i) => { s += `<circle cx="${m.l + i * bw + bw / 2}" cy="${Yc(r.cumulative)}" r="2.6" fill="${COLORS.ink}"/>`; });
  s += `<line x1="${m.l}" x2="${W - m.r}" y1="${H - m.b}" y2="${H - m.b}" stroke="${COLORS.ink2}"/>`;
  s += `<text x="${m.l - 36}" y="${(m.t + H - m.b) / 2}" transform="rotate(-90 ${m.l - 36} ${(m.t + H - m.b) / 2})" text-anchor="middle" class="axis">Share of yearly value (bars)</text>`;
  s += `<text x="${W - 12}" y="${(m.t + H - m.b) / 2}" transform="rotate(90 ${W - 12} ${(m.t + H - m.b) / 2})" text-anchor="middle" class="axis">Cumulative share (line)</text>`;
  s += "</svg>";
  return s;
}

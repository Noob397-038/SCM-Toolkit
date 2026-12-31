// Freight Planner: pure calculation functions. No DOM, no dependencies, tested with `npm test`.

/** Container types. Volume is usable internal volume in CBM, payload in kg, dims are internal length x width x height in cm. */
export const CONTAINERS = {
  c20: { id: "c20", name: "20 ft", volume: 33, payload: 28000, dims: [589, 235, 239] },
  c40: { id: "c40", name: "40 ft", volume: 67, payload: 26500, dims: [1203, 235, 239] },
  c40hc: { id: "c40hc", name: "40 ft high cube", volume: 76, payload: 26000, dims: [1203, 235, 269] },
};
export const CONTAINER_IDS = ["c20", "c40", "c40hc"];

export const DEFAULT_RATES = {
  airRate: 4.5,          // per chargeable kg
  airVolFactor: 167,     // kg per CBM (IATA standard)
  airTransit: 5,         // days door to door
  lclRate: 65,           // per CBM or tonne, whichever is greater
  lclMin: 1,             // minimum chargeable CBM
  lclTransit: 35,        // days
  c20: 1500, c40: 2600, c40hc: 2750,   // per container
  fclTransit: 30,        // days
  packEff: 85,           // % of container volume that cartons can use
  financeRate: 12,       // % a year cost of money tied up in goods in transit
  distance: 8000,        // km, straight line between origin and destination
  seaFactor: 1.3,        // sea route length as a multiple of the straight-line distance
  co2Air: 0.6,           // kg CO2e per tonne-km (indicative)
  co2Sea: 0.016,         // kg CO2e per tonne-km (indicative)
};

export const DEFAULT_LINE = { name: "Product A", cartons: 800, l: 60, w: 40, h: 40, kg: 18, units: 24 };

/** Validate cargo lines and rates. Returns plain-language problems. */
export function validate(lines, r) {
  const e = [];
  if (!lines.length) e.push("Add at least one cargo line.");
  lines.forEach((x, i) => {
    const n = x.name || `Line ${i + 1}`;
    if (!(x.cartons > 0) || !Number.isFinite(x.cartons)) e.push(`${n}: number of cartons must be above zero.`);
    if (![x.l, x.w, x.h].every(v => v > 0 && Number.isFinite(v))) e.push(`${n}: carton length, width and height must be above zero.`);
    if (!(x.kg > 0) || !Number.isFinite(x.kg)) e.push(`${n}: carton weight must be above zero.`);
    if (!(x.units >= 0) || !Number.isFinite(x.units)) e.push(`${n}: units per carton cannot be negative.`);
  });
  if (!(r.packEff > 0 && r.packEff <= 100)) e.push("Packing efficiency must be above 0 and at most 100 %.");
  if (Object.values(r).some(v => !(Number.isFinite(v) && v >= 0))) e.push("Fill in every rate and assumption with a number of zero or more.");
  if (!(r.airVolFactor > 0)) e.push("The air volumetric factor must be above zero.");
  return [...new Set(e)];
}

/** Cartons whose dimensions cannot fit through a container whatever way they are turned. */
export function oversize(lines) {
  const out = [];
  for (const x of lines) {
    const c = [x.l, x.w, x.h].sort((a, b) => b - a);
    for (const id of CONTAINER_IDS) {
      const d = [...CONTAINERS[id].dims].sort((a, b) => b - a);
      if (c[0] > d[0] || c[1] > d[1] || c[2] > d[2]) out.push({ name: x.name, container: id });
    }
  }
  return out;
}

/** Totals for all cargo lines. */
export function totals(lines) {
  let cartons = 0, cbm = 0, kg = 0, units = 0;
  for (const x of lines) {
    cartons += x.cartons;
    cbm += x.cartons * x.l * x.w * x.h / 1e6;
    kg += x.cartons * x.kg;
    units += x.cartons * (x.units || 0);
  }
  return { cartons, cbm, kg, units };
}

/** Air freight: charged on the greater of actual and volumetric weight. */
export function airQuote(t, r) {
  const volKg = t.cbm * r.airVolFactor;
  const chargeable = Math.max(t.kg, volKg);
  return { mode: "air", chargeableKg: chargeable, volumetricKg: volKg, basis: volKg > t.kg ? "volume" : "weight", cost: chargeable * r.airRate, days: r.airTransit };
}

/** LCL: charged per freight ton, the greater of CBM and tonnes, with a minimum. */
export function lclQuote(t, r) {
  const tonnes = t.kg / 1000;
  const ft = Math.max(t.cbm, tonnes);
  const chargeable = Math.max(ft, r.lclMin);
  return { mode: "lcl", chargeable, basis: chargeable === r.lclMin && ft < r.lclMin ? "minimum" : t.cbm >= tonnes ? "volume" : "weight", cost: chargeable * r.lclRate, days: r.lclTransit };
}

/** How many containers of one type are needed, which limit decides, and how full they are. */
export function fclSingle(t, r, id) {
  const c = CONTAINERS[id], usable = c.volume * r.packEff / 100;
  const byVol = Math.ceil(t.cbm / usable - 1e-9), byKg = Math.ceil(t.kg / c.payload - 1e-9);
  const n = Math.max(1, byVol, byKg);
  const volCap = n * usable, kgCap = n * c.payload;
  return {
    id, name: c.name, n, byVol, byKg, limit: byKg > byVol ? "weight" : byVol > byKg ? "volume" : "both",
    volumePct: t.cbm / (n * c.volume) * 100, usableVolumePct: t.cbm / volCap * 100, weightPct: t.kg / kgCap * 100,
    spareCartons: Math.max(0, Math.floor(Math.min((volCap - t.cbm) / (t.cbm / t.cartons), (kgCap - t.kg) / (t.kg / t.cartons)) + 1e-9)),
    cost: n * r[id],
  };
}

/** Cheapest mix of container types that holds the cargo (by volume and weight). Ties go to fewer containers. */
export function fclMix(t, r) {
  const single = CONTAINER_IDS.map(id => fclSingle(t, r, id));
  const max = Object.fromEntries(single.map(s => [s.id, s.n]));
  let best = null;
  for (let a = 0; a <= max.c20; a++) for (let b = 0; b <= max.c40; b++) for (let c = 0; c <= max.c40hc; c++) {
    if (a + b + c === 0) continue;
    const vol = (a * CONTAINERS.c20.volume + b * CONTAINERS.c40.volume + c * CONTAINERS.c40hc.volume) * r.packEff / 100;
    const kg = a * CONTAINERS.c20.payload + b * CONTAINERS.c40.payload + c * CONTAINERS.c40hc.payload;
    if (vol + 1e-9 < t.cbm || kg + 1e-9 < t.kg) continue;
    const cost = a * r.c20 + b * r.c40 + c * r.c40hc, count = a + b + c;
    if (!best || cost < best.cost - 1e-9 || (Math.abs(cost - best.cost) < 1e-9 && count < best.count)) best = { c20: a, c40: b, c40hc: c, count, cost, vol, kg };
  }
  return { ...best, days: r.fclTransit };
}

/** Indicative CO2e in kg. Air uses chargeable weight, sea uses actual weight. */
export function co2(mode, t, r, air) {
  if (mode === "air") return (air.chargeableKg / 1000) * r.distance * r.co2Air;
  return (t.kg / 1000) * r.distance * r.seaFactor * r.co2Sea;
}

/** Cost of money tied up in goods on the way. */
export function transitFinance(value, days, ratePct) {
  return value > 0 ? value * (ratePct / 100) * (days / 365) : 0;
}

/** Full comparison of the transport options. value = cargo value (optional). */
export function compare(lines, r, value = 0) {
  const t = totals(lines);
  const air = airQuote(t, r), lcl = lclQuote(t, r), fcl = fclMix(t, r), single = CONTAINER_IDS.map(id => fclSingle(t, r, id));
  const rows = [
    { key: "air", label: "Air freight", freight: air.cost, days: air.days, co2: co2("air", t, r, air), detail: `${fmt(air.chargeableKg)} chargeable kg (${air.basis})` },
    { key: "lcl", label: "Sea LCL (shared container)", freight: lcl.cost, days: lcl.days, co2: co2("lcl", t, r), detail: `${fmt(lcl.chargeable, 2)} ${lcl.basis === "weight" ? "tonnes" : "CBM"} charged${lcl.basis === "minimum" ? " (minimum)" : ""}` },
    { key: "fcl", label: "Sea FCL (own containers)", freight: fcl.cost, days: fcl.days, co2: co2("fcl", t, r), detail: mixText(fcl) },
  ];
  rows.forEach(x => {
    x.finance = transitFinance(value, x.days, r.financeRate);
    x.total = x.freight + x.finance;
    x.perKg = t.kg > 0 ? x.freight / t.kg : 0;
    x.perUnit = t.units > 0 ? x.freight / t.units : null;
    x.perCarton = x.freight / t.cartons;
  });
  // every mode that ties for the lowest value is returned
  const lowest = f => { const m = Math.min(...rows.map(f)); return rows.filter(x => f(x) <= m + 1e-9 * Math.max(1, Math.abs(m))).map(x => x.key); };
  const cheapest = lowest(x => x.total), fastest = lowest(x => x.days), greenest = lowest(x => x.co2);
  // below this volume LCL beats a 20 ft container (when weight is not the limit)
  const lclBreakeven = r.lclRate > 0 ? Math.max(r.c20 / r.lclRate, r.lclMin) : Infinity;
  return { totals: t, air, lcl, fcl, single, rows, cheapest, fastest, greenest, lclBreakeven };
}

function mixText(m) {
  const p = [];
  if (m.c40hc) p.push(`${m.c40hc} x 40 ft HC`);
  if (m.c40) p.push(`${m.c40} x 40 ft`);
  if (m.c20) p.push(`${m.c20} x 20 ft`);
  return p.join(" + ");
}
const fmt = (n, d = 0) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

/** Incoterms 2020: who pays for which leg. S = seller, B = buyer, "-" = no obligation (agree it separately). */
export const INCOTERM_LEGS = [
  "Pick-up and loading at the seller",
  "Export clearance",
  "Origin terminal charges",
  "Main carriage (sea or air)",
  "Cargo insurance",
  "Destination terminal charges",
  "Import clearance, duty and taxes",
  "Delivery to the buyer's door",
];
export const INCOTERMS = [
  { code: "EXW", name: "Ex Works", any: true, legs: ["B", "B", "B", "B", "-", "B", "B", "B"], risk: "At the seller's premises, goods made available.", note: "Least work for the seller. The buyer also loads the truck and clears export." },
  { code: "FCA", name: "Free Carrier", any: true, legs: ["S", "S", "B", "B", "-", "B", "B", "B"], risk: "When handed to the buyer's carrier at the named place.", note: "A common choice for containers and air freight." },
  { code: "FOB", name: "Free On Board", any: false, legs: ["S", "S", "S", "B", "-", "B", "B", "B"], risk: "When the goods are on board the ship.", note: "Sea and inland waterway only. Not for containers handed over at a terminal (use FCA)." },
  { code: "CIF", name: "Cost, Insurance and Freight", any: false, legs: ["S", "S", "S", "S", "S", "B", "B", "B"], risk: "When the goods are on board the ship, although the seller pays freight.", note: "The seller must buy minimum cover only." },
  { code: "DAP", name: "Delivered At Place", any: true, legs: ["S", "S", "S", "S", "-", "S", "B", "S"], risk: "At the named destination, ready to unload.", note: "The buyer unloads and clears import. The seller carries the risk until then and may insure at their own cost." },
  { code: "DDP", name: "Delivered Duty Paid", any: true, legs: ["S", "S", "S", "S", "-", "S", "S", "S"], risk: "At the named destination, ready to unload.", note: "Most work for the seller, including import duty and taxes. Check that the seller can clear import in the buyer's country." },
];

// Working for the Freight Planner. Every result comes from the calc functions.
import { compare } from "./calc.js";

const v = (name, value) => ({ name, value: Number(value) });
const step = (label, formula, values, value, unit) => ({ label, formula, values, value, unit });

export function buildFreightSteps(lines, rates, value = 0) {
  const { totals: t, air, lcl, fcl, rows } = compare(lines, rates, value);
  const list = [
    step("Total cartons", "sum of cartons on all lines", [v("Lines", lines.length)], t.cartons, "cartons"),
    step("Total volume", "sum of cartons x L x W x H (cm) / 1,000,000", [v("Cartons", t.cartons)], t.cbm, "CBM"),
    step("Total weight", "sum of cartons x kg per carton", [v("Cartons", t.cartons)], t.kg, "kg"),
    step("Air chargeable weight", "larger of actual kg and CBM x volume factor",
      [v("Actual kg", t.kg), v("Volumetric kg", air.volumetricKg)], air.chargeableKg, "kg"),
    step("Air cost", "chargeable kg x air rate",
      [v("Chargeable kg", air.chargeableKg), v("Air rate", rates.airRate)], air.cost, ""),
    step("LCL cost", "charged units (CBM or tonnes, with minimum) x LCL rate",
      [v("Charged", lcl.chargeable), v("LCL rate", rates.lclRate)], lcl.cost, ""),
    step("Cheapest FCL mix cost", "sum of containers x price of each",
      [v("20 ft", fcl.c20), v("40 ft", fcl.c40), v("40 ft HC", fcl.c40hc)], fcl.cost, "")
  ];
  if (value > 0) {
    for (const row of rows) {
      list.push(step(`Money in transit: ${row.label}`, "value x yearly rate / 100 x days / 365",
        [v("Value", value), v("Rate %", rates.financeRate), v("Days", row.days)], row.finance, ""));
    }
  }
  return list;
}

// Working for the Inventory Planner. Every result is read from planItem(), nothing is recalculated.
const v = (name, value, unit) => ({ name, value: Number(value), ...(unit ? { unit } : {}) });
const step = (label, formula, values, value, unit) => ({ label, formula, values, value, unit });

export function buildInventorySteps(p, plan) {
  const D = v("D (yearly demand)", p.annualDemand), S = v("S (cost per order)", p.orderCost);
  const H = v("H (holding per unit a year)", plan.holding), Q = v("Q (order quantity)", plan.eoq);
  const list = [];
  if (p.holdingMode !== "amount") {
    list.push(step("Holding cost per unit", "H = unit cost x holding rate / 100",
      [v("Unit cost", p.unitCost), v("Holding rate", p.holdingRate, "%")], plan.holding, ""));
  }
  list.push(
    step("Economic order quantity", "Q = sqrt(2 x D x S / H)", [D, S, H], plan.eoq, "units"),
    step("Orders a year", "N = D / Q", [D, Q], plan.ordersPerYear, "orders"),
    step("Safety stock", "SS = z x sigma of lead time demand",
      [v("z", plan.z), v("Sigma", plan.sigmaLT)], plan.safetyStock, "units"),
    step("Reorder point", "R = lead time demand + SS",
      [v("Lead time demand", plan.leadDemand), v("SS", plan.safetyStock)], plan.rop, "units"),
    step("Yearly ordering cost", "N x S", [v("N", plan.ordersPerYear), S], plan.costs.ordering, ""),
    step("Yearly holding cost", "(Q / 2 + SS) x H", [Q, v("SS", plan.safetyStock), H], plan.costs.holding, ""),
    step("Yearly total", "ordering + holding + buying",
      [v("Ordering", plan.costs.ordering), v("Holding", plan.costs.holding), v("Buying", plan.costs.purchase)], plan.costs.total, "")
  );
  return list;
}

/* Pure EOQ (Economic Order Quantity) calculation module for SCM-Toolkit */

export const DAYS_PER_YEAR = 365;

const TEXT = {
  invalidInputs: "Inputs must be provided as an object.",
  demandError: "Annual demand must be a number greater than 0.",
  orderCostError: "Ordering cost per order must be a number greater than 0.",
  holdingCostError: "Holding cost per unit per year must be a number greater than 0.",
  holdingOrDerivedError: "Enter a holding cost greater than 0, or enter both unit cost and holding rate greater than 0.",
  unitCostError: "Unit cost must be a number greater than 0 when provided.",
  holdingRateError: "Holding rate must be a number greater than 0 when provided.",
  stepHoldingLabel: "Holding cost per unit per year",
  stepEoqLabel: "Economic order quantity (EOQ)",
  stepOrdersLabel: "Orders per year",
  stepDaysLabel: "Time between orders (365 days per year)",
  stepOrderingLabel: "Annual ordering cost",
  stepHoldingCostLabel: "Annual holding cost",
  stepRelevantLabel: "Total relevant cost",
  stepPurchaseLabel: "Annual purchase cost",
  stepTotalLabel: "Total annual cost"
};

function isMissing(value) {
  return value === null || value === undefined || (typeof value === "number" && Number.isNaN(value));
}

function isPositiveFinite(value) {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

/**
 * Return the holding cost per unit per year if valid or derivable from unitCost x holdingRate.
 * Returns null if holding cost cannot be resolved to a positive finite number.
 */
export function resolveHoldingCost(inputs) {
  if (!inputs || typeof inputs !== "object") {
    return null;
  }

  if (!isMissing(inputs.holdingCost)) {
    return isPositiveFinite(inputs.holdingCost) ? inputs.holdingCost : null;
  }

  if (isPositiveFinite(inputs.unitCost) && isPositiveFinite(inputs.holdingRate)) {
    return inputs.unitCost * inputs.holdingRate;
  }

  return null;
}

/**
 * Validate EOQ inputs. Returns an array of friendly problem strings; empty when valid.
 */
export function validateInputs(inputs) {
  const errors = [];

  if (!inputs || typeof inputs !== "object") {
    errors.push(TEXT.invalidInputs);
    return errors;
  }

  if (!isPositiveFinite(inputs.demand)) {
    errors.push(TEXT.demandError);
  }

  if (!isPositiveFinite(inputs.orderCost)) {
    errors.push(TEXT.orderCostError);
  }

  const hasUnitCost = !isMissing(inputs.unitCost);
  const hasHoldingRate = !isMissing(inputs.holdingRate);

  if (hasUnitCost && !isPositiveFinite(inputs.unitCost)) {
    errors.push(TEXT.unitCostError);
  }

  if (hasHoldingRate && !isPositiveFinite(inputs.holdingRate)) {
    errors.push(TEXT.holdingRateError);
  }

  if (isMissing(inputs.holdingCost)) {
    if (!(isPositiveFinite(inputs.unitCost) && isPositiveFinite(inputs.holdingRate))) {
      errors.push(TEXT.holdingOrDerivedError);
    }
  } else if (!isPositiveFinite(inputs.holdingCost)) {
    errors.push(TEXT.holdingCostError);
  }

  return errors;
}

/**
 * Calculate EOQ, order frequency, costs, and step-by-step working.
 */
export function calcEoq(inputs) {
  const errors = validateInputs(inputs);
  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const D = inputs.demand;
  const S = inputs.orderCost;
  const derivedHolding = isMissing(inputs.holdingCost);
  const H = resolveHoldingCost(inputs);
  const includePurchase = isPositiveFinite(inputs.unitCost);

  const quantity = Math.sqrt((2 * D * S) / H);
  const quantityRounded = Math.round(quantity);
  const ordersPerYear = D / quantity;
  const daysBetweenOrders = DAYS_PER_YEAR / ordersPerYear;
  const orderingCost = ordersPerYear * S;
  const holdingCost = (quantity / 2) * H;
  const totalRelevantCost = orderingCost + holdingCost;

  const purchaseCost = includePurchase ? D * inputs.unitCost : null;
  const totalCost = includePurchase ? purchaseCost + totalRelevantCost : null;

  const steps = [];

  if (derivedHolding) {
    steps.push({
      label: TEXT.stepHoldingLabel,
      formula: "H = unit cost x holding rate",
      values: [
        { name: "unit cost", value: inputs.unitCost, unit: "cost" },
        { name: "holding rate", value: inputs.holdingRate }
      ],
      value: H,
      unit: "cost/unit/year"
    });
  }

  steps.push(
    {
      label: TEXT.stepEoqLabel,
      formula: "Q = sqrt(2 x D x S / H)",
      values: [
        { name: "D", value: D, unit: "units/year" },
        { name: "S", value: S, unit: "cost" },
        { name: "H", value: H, unit: "cost/unit/year" }
      ],
      value: quantity,
      unit: "units"
    },
    {
      label: TEXT.stepOrdersLabel,
      formula: "N = D / Q",
      values: [
        { name: "D", value: D, unit: "units/year" },
        { name: "Q", value: quantity, unit: "units" }
      ],
      value: ordersPerYear,
      unit: "orders/year"
    },
    {
      label: TEXT.stepDaysLabel,
      formula: "T = 365 / N",
      values: [
        { name: "N", value: ordersPerYear, unit: "orders/year" }
      ],
      value: daysBetweenOrders,
      unit: "days"
    },
    {
      label: TEXT.stepOrderingLabel,
      formula: "Ordering cost = N x S",
      values: [
        { name: "N", value: ordersPerYear, unit: "orders/year" },
        { name: "S", value: S, unit: "cost" }
      ],
      value: orderingCost,
      unit: "cost"
    },
    {
      label: TEXT.stepHoldingCostLabel,
      formula: "Holding cost = (Q / 2) x H",
      values: [
        { name: "Q", value: quantity, unit: "units" },
        { name: "H", value: H, unit: "cost/unit/year" }
      ],
      value: holdingCost,
      unit: "cost"
    },
    {
      label: TEXT.stepRelevantLabel,
      formula: "Total relevant cost = Ordering cost + Holding cost",
      values: [
        { name: "Ordering cost", value: orderingCost, unit: "cost" },
        { name: "Holding cost", value: holdingCost, unit: "cost" }
      ],
      value: totalRelevantCost,
      unit: "cost"
    }
  );

  if (includePurchase) {
    steps.push(
      {
        label: TEXT.stepPurchaseLabel,
        formula: "Purchase cost = D x unit cost",
        values: [
          { name: "D", value: D, unit: "units/year" },
          { name: "unit cost", value: inputs.unitCost, unit: "cost" }
        ],
        value: purchaseCost,
        unit: "cost"
      },
      {
        label: TEXT.stepTotalLabel,
        formula: "Total cost = Purchase cost + Total relevant cost",
        values: [
          { name: "Purchase cost", value: purchaseCost, unit: "cost" },
          { name: "Total relevant cost", value: totalRelevantCost, unit: "cost" }
        ],
        value: totalCost,
        unit: "cost"
      }
    );
  }

  return {
    ok: true,
    result: {
      quantity,
      quantityRounded,
      ordersPerYear,
      daysBetweenOrders,
      orderingCost,
      holdingCost,
      totalRelevantCost,
      purchaseCost,
      totalCost
    },
    steps
  };
}

/**
 * Calculate annual relevant cost (ordering + holding) if ordering q units each time.
 * Returns null if inputs or q are invalid.
 */
export function costAtQuantity(inputs, q) {
  if (!inputs || typeof inputs !== "object") {
    return null;
  }
  const D = inputs.demand;
  const S = inputs.orderCost;
  const H = resolveHoldingCost(inputs);

  if (!isPositiveFinite(D) || !isPositiveFinite(S) || !isPositiveFinite(H) || !isPositiveFinite(q)) {
    return null;
  }

  return (D / q) * S + (q / 2) * H;
}

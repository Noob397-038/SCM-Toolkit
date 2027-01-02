/* Landed cost: what an imported purchase really costs once freight, insurance, duty, tax and handling are added. */

const TEXT = {
  quantity: "Quantity must be a number greater than 0.",
  unitCost: "Unit cost must be a number greater than 0.",
  nonNegative: (label) => `${label} must be 0 or more.`,
  fees: "Freight and other costs",
  labels: {
    freight: "Freight",
    insurancePct: "Insurance rate",
    dutyPct: "Customs duty rate",
    otherDutyPct: "Other duty rate",
    vatPct: "VAT rate",
    clearing: "Clearing and port charges",
    inland: "Inland transport",
    other: "Other costs"
  }
};

const isNum = (v) => typeof v === "number" && Number.isFinite(v);

/** inputs: { quantity, unitCost, freight, insurancePct, dutyPct, otherDutyPct, vatPct, vatRecoverable, clearing, inland, other }
 * Blank optional values should be passed as 0. vatRecoverable is true or false. */
export function validateInputs(inputs) {
  const errors = [];
  if (!inputs || typeof inputs !== "object") {
    return ["Inputs must be provided as an object."];
  }
  if (!isNum(inputs.quantity) || inputs.quantity <= 0) {
    errors.push(TEXT.quantity);
  }
  if (!isNum(inputs.unitCost) || inputs.unitCost <= 0) {
    errors.push(TEXT.unitCost);
  }
  for (const key of ["freight", "insurancePct", "dutyPct", "otherDutyPct", "vatPct", "clearing", "inland", "other"]) {
    if (!isNum(inputs[key]) || inputs[key] < 0) {
      errors.push(TEXT.nonNegative(TEXT.labels[key]));
    }
  }
  return errors;
}

export function calcLandedCost(inputs) {
  const errors = validateInputs(inputs);
  if (errors.length > 0) {
    return { ok: false, errors };
  }
  const { quantity, unitCost, freight, insurancePct, dutyPct, otherDutyPct, vatPct, clearing, inland, other } = inputs;
  const vatRecoverable = Boolean(inputs.vatRecoverable);

  const goods = quantity * unitCost;
  const insurance = ((goods + freight) * insurancePct) / 100;
  const cif = goods + freight + insurance;
  const duty = (cif * dutyPct) / 100;
  const otherDuty = (cif * otherDutyPct) / 100;
  const vatBase = cif + duty + otherDuty;
  const vat = (vatBase * vatPct) / 100;
  const vatInCost = vatRecoverable ? 0 : vat;
  const handling = clearing + inland + other;
  const total = cif + duty + otherDuty + vatInCost + handling;
  const perUnit = total / quantity;
  const upliftPct = ((total - goods) / goods) * 100;

  const steps = [
    { label: "Goods value", formula: "Goods = quantity x unit cost",
      values: [{ name: "quantity", value: quantity, unit: "units" }, { name: "unit cost", value: unitCost }], value: goods },
    { label: "Insurance", formula: "Insurance = (goods + freight) x rate / 100",
      values: [{ name: "goods", value: goods }, { name: "freight", value: freight }, { name: "rate", value: insurancePct, unit: "%" }], value: insurance },
    { label: "CIF value (goods + freight + insurance)", formula: "CIF = goods + freight + insurance",
      values: [{ name: "goods", value: goods }, { name: "freight", value: freight }, { name: "insurance", value: insurance }], value: cif },
    { label: "Customs duty", formula: "Duty = CIF x duty rate / 100",
      values: [{ name: "CIF", value: cif }, { name: "rate", value: dutyPct, unit: "%" }], value: duty },
    { label: "Other duty", formula: "Other duty = CIF x other duty rate / 100",
      values: [{ name: "CIF", value: cif }, { name: "rate", value: otherDutyPct, unit: "%" }], value: otherDuty },
    { label: "VAT", formula: "VAT = (CIF + duty + other duty) x VAT rate / 100",
      values: [{ name: "CIF", value: cif }, { name: "duty", value: duty }, { name: "other duty", value: otherDuty }, { name: "rate", value: vatPct, unit: "%" }], value: vat },
    { label: vatRecoverable ? "VAT in landed cost (recoverable, so excluded)" : "VAT in landed cost (not recoverable, so included)",
      formula: vatRecoverable ? "VAT in cost = 0" : "VAT in cost = VAT",
      values: [{ name: "VAT", value: vat }], value: vatInCost },
    { label: "Handling and local costs", formula: "Handling = clearing + inland transport + other",
      values: [{ name: "clearing", value: clearing }, { name: "inland", value: inland }, { name: "other", value: other }], value: handling },
    { label: "Total landed cost", formula: "Total = CIF + duty + other duty + VAT in cost + handling",
      values: [{ name: "CIF", value: cif }, { name: "duty", value: duty }, { name: "other duty", value: otherDuty }, { name: "VAT in cost", value: vatInCost }, { name: "handling", value: handling }], value: total },
    { label: "Landed cost per unit", formula: "Per unit = total / quantity",
      values: [{ name: "total", value: total }, { name: "quantity", value: quantity, unit: "units" }], value: perUnit },
    { label: "Uplift over goods value", formula: "Uplift = (total - goods) / goods x 100",
      values: [{ name: "total", value: total }, { name: "goods", value: goods }], value: upliftPct, unit: "%" }
  ];

  return {
    ok: true,
    result: { goods, freight, insurance, cif, duty, otherDuty, vat, vatInCost, handling, total, perUnit, upliftPct, vatRecoverable },
    steps
  };
}

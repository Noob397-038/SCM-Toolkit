/* Supplier scorecard: rank suppliers by a weighted score across criteria. Pure functions, no DOM. */

export const MAX_CRITERIA = 6;
export const MAX_SUPPLIERS = 5;

const isNum = (v) => typeof v === "number" && Number.isFinite(v);

/** input: { scaleMax, criteria:[{name, weight}], suppliers:[{name, scores:[one number per criterion]}] } */
export function validateInput(input) {
  const errors = [];
  if (!input || typeof input !== "object") {
    return ["Inputs must be provided as an object."];
  }
  const { scaleMax, criteria, suppliers } = input;
  if (!isNum(scaleMax) || scaleMax <= 0) {
    errors.push("The score scale must be a number greater than 0.");
  }
  if (!Array.isArray(criteria) || criteria.length < 1) {
    errors.push("Enter at least one criterion with a weight.");
  } else {
    if (criteria.length > MAX_CRITERIA) {
      errors.push(`Use at most ${MAX_CRITERIA} criteria.`);
    }
    criteria.forEach((c) => {
      if (!isNum(c.weight) || c.weight <= 0) {
        errors.push(`The weight for "${c.name}" must be a number greater than 0.`);
      }
    });
  }
  if (!Array.isArray(suppliers) || suppliers.length < 2) {
    errors.push("Enter at least two suppliers to compare.");
  } else {
    if (suppliers.length > MAX_SUPPLIERS) {
      errors.push(`Use at most ${MAX_SUPPLIERS} suppliers.`);
    }
    const seen = new Set();
    suppliers.forEach((s) => {
      if (seen.has(s.name)) {
        errors.push(`Supplier name "${s.name}" is used twice. Use different names.`);
      }
      seen.add(s.name);
      (criteria || []).forEach((c, i) => {
        const score = s.scores ? s.scores[i] : undefined;
        if (!isNum(score)) {
          errors.push(`Enter a score for ${s.name} on ${c.name}.`);
        } else if (isNum(scaleMax) && (score < 0 || score > scaleMax)) {
          errors.push(`The score for ${s.name} on ${c.name} must be between 0 and ${scaleMax}.`);
        }
      });
    });
  }
  return errors;
}

export function scoreSuppliers(input) {
  const errors = validateInput(input);
  if (errors.length > 0) {
    return { ok: false, errors };
  }
  const { scaleMax, criteria, suppliers } = input;
  const totalWeight = criteria.reduce((sum, c) => sum + c.weight, 0);
  const shares = criteria.map((c) => c.weight / totalWeight);

  const scored = suppliers.map((s, index) => {
    const contributions = criteria.map((_, i) => shares[i] * s.scores[i]);
    const weighted = contributions.reduce((a, b) => a + b, 0);
    return { name: s.name, index, scores: s.scores, contributions, weighted, percent: (weighted / scaleMax) * 100 };
  });
  const ranked = [...scored].sort((a, b) => b.weighted - a.weighted || a.index - b.index);
  ranked.forEach((s, i) => {
    s.rank = i > 0 && Math.abs(s.weighted - ranked[i - 1].weighted) < 1e-12 ? ranked[i - 1].rank : i + 1;
  });
  const winner = ranked[0];
  const runnerUp = ranked[1];
  const margin = winner.weighted - runnerUp.weighted;
  const tied = ranked.filter((s) => s.rank === 1).length > 1;

  const bestPerCriterion = criteria.map((c, i) => {
    const top = Math.max(...suppliers.map((s) => s.scores[i]));
    return { criterion: c.name, score: top, suppliers: suppliers.filter((s) => s.scores[i] === top).map((s) => s.name) };
  });

  const steps = [
    { label: "Weight shares", formula: "share = weight / total of all weights",
      values: [...criteria.map((c) => ({ name: `${c.name} weight`, value: c.weight })), { name: "total weight", value: totalWeight }],
      value: 1, unit: "(shares add up to 1)" },
    ...criteria.map((c, i) => ({
      label: `${winner.name}: ${c.name}`, formula: "contribution = share x score",
      values: [{ name: "share", value: shares[i] }, { name: "score", value: winner.scores[i] }], value: winner.contributions[i]
    })),
    { label: `${winner.name}: weighted score`, formula: "weighted score = sum of contributions",
      values: criteria.map((c, i) => ({ name: c.name, value: winner.contributions[i] })), value: winner.weighted, unit: `out of ${scaleMax}` },
    { label: "Lead over the runner-up", formula: "lead = winner score - runner-up score",
      values: [{ name: winner.name, value: winner.weighted }, { name: runnerUp.name, value: runnerUp.weighted }], value: margin }
  ];

  return { ok: true, result: { scaleMax, criteria, shares, suppliers: scored, ranked, winner, runnerUp, margin, tied, bestPerCriterion }, steps };
}

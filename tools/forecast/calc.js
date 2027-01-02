/* Demand forecasting: naive, moving average, simple exponential smoothing and Holt's trend method,
 * compared on the same past periods with standard error measures. Pure functions, no DOM. */

export const MIN_POINTS = 4;
export const MAX_POINTS = 120;

const isNum = (v) => typeof v === "number" && Number.isFinite(v);

/** Turn pasted text into numbers. Returns { values, errors }. */
export function parseSeries(text) {
  const errors = [];
  const pieces = typeof text === "string" ? text.split(/[\n\r,;\t ]+/).filter((p) => p !== "") : [];
  const values = [];
  for (const piece of pieces) {
    const n = Number(piece.replace(/,/g, ""));
    if (!Number.isFinite(n)) {
      errors.push(`"${piece}" is not a number.`);
    } else {
      values.push(n);
    }
  }
  if (errors.length === 0 && values.length < MIN_POINTS) {
    errors.push(`Enter at least ${MIN_POINTS} past periods of demand (you entered ${values.length}).`);
  }
  if (values.length > MAX_POINTS) {
    errors.push(`Use at most ${MAX_POINTS} periods (you entered ${values.length}).`);
  }
  if (errors.length === 0 && values.some((v) => v < 0)) {
    errors.push("Demand cannot be negative.");
  }
  return { values, errors };
}

export function validateParams({ periods, alpha, beta, horizon }, seriesLength) {
  const errors = [];
  if (!Number.isInteger(periods) || periods < 2 || periods > 12 || (isNum(seriesLength) && periods >= seriesLength)) {
    errors.push("Moving average periods must be a whole number from 2 to 12, and fewer than the number of past periods.");
  }
  if (!isNum(alpha) || alpha <= 0 || alpha > 1) {
    errors.push("Alpha must be greater than 0 and at most 1.");
  }
  if (!isNum(beta) || beta <= 0 || beta > 1) {
    errors.push("Beta must be greater than 0 and at most 1.");
  }
  if (!Number.isInteger(horizon) || horizon < 1 || horizon > 12) {
    errors.push("Periods to forecast must be a whole number from 1 to 12.");
  }
  return errors;
}

/** Each method returns { forecasts, start, next(h) }: forecasts[t] is the forecast made for period t
 * before seeing it (null when not available); next(h) is the forecast h periods after the last one. */

export function naive(y) {
  const forecasts = y.map((_, t) => (t >= 1 ? y[t - 1] : null));
  return { forecasts, start: 1, next: () => y[y.length - 1] };
}

export function movingAverage(y, n) {
  const mean = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
  const forecasts = y.map((_, t) => (t >= n ? mean(y.slice(t - n, t)) : null));
  return { forecasts, start: n, next: () => mean(y.slice(y.length - n)) };
}

export function exponentialSmoothing(y, alpha) {
  const forecasts = y.map(() => null);
  let level = y[0];
  for (let t = 1; t < y.length; t += 1) {
    forecasts[t] = level;
    level = alpha * y[t] + (1 - alpha) * level;
  }
  return { forecasts, start: 1, next: () => level, level };
}

export function holt(y, alpha, beta) {
  const forecasts = y.map(() => null);
  let level = y[1];
  let trend = y[1] - y[0];
  for (let t = 2; t < y.length; t += 1) {
    forecasts[t] = level + trend;
    const newLevel = alpha * y[t] + (1 - alpha) * (level + trend);
    trend = beta * (newLevel - level) + (1 - beta) * trend;
    level = newLevel;
  }
  return { forecasts, start: 2, next: (h = 1) => level + h * trend, level, trend };
}

/** Error measures over periods from `from` to the end, using only periods that have a forecast. */
export function errorMeasures(actual, forecasts, from = 0) {
  let count = 0;
  let sumAbs = 0;
  let sumSq = 0;
  let sumErr = 0;
  let sumPct = 0;
  let pctCount = 0;
  for (let t = Math.max(from, 0); t < actual.length; t += 1) {
    const f = forecasts[t];
    if (f === null || f === undefined) {
      continue;
    }
    const e = actual[t] - f;
    count += 1;
    sumAbs += Math.abs(e);
    sumSq += e * e;
    sumErr += e;
    if (actual[t] !== 0) {
      sumPct += Math.abs(e / actual[t]);
      pctCount += 1;
    }
  }
  if (count === 0) {
    return null;
  }
  const mad = sumAbs / count;
  return {
    count,
    mad,
    mse: sumSq / count,
    rmse: Math.sqrt(sumSq / count),
    mape: pctCount > 0 ? (sumPct / pctCount) * 100 : null,
    bias: sumErr / count,
    trackingSignal: mad > 0 ? sumErr / mad : 0
  };
}

/** Run every method on the series and compare them over the same window. */
export function compareMethods(y, params) {
  const { periods, alpha, beta, horizon } = params;
  const defs = [
    { id: "naive", name: "Naive (last period)", short: "Naive", run: naive(y) },
    { id: "ma", name: `Moving average (${periods} periods)`, short: "Moving average", run: movingAverage(y, periods) },
    { id: "ses", name: `Exponential smoothing (alpha ${alpha})`, short: "Exponential smoothing", run: exponentialSmoothing(y, alpha) },
    { id: "holt", name: `Holt trend (alpha ${alpha}, beta ${beta})`, short: "Holt trend", run: holt(y, alpha, beta) }
  ];
  const commonStart = Math.max(...defs.map((d) => d.run.start));
  const methods = defs.map((d) => {
    const future = [];
    for (let h = 1; h <= horizon; h += 1) {
      future.push(d.run.next(h));
    }
    return {
      id: d.id,
      name: d.name,
      short: d.short,
      forecasts: d.run.forecasts,
      future,
      measures: errorMeasures(y, d.run.forecasts, commonStart)
    };
  });
  const scored = methods.filter((m) => m.measures);
  const best = scored.length > 0 ? scored.reduce((a, b) => (b.measures.mad < a.measures.mad ? b : a)) : null;
  return { methods, best, commonStart, evaluated: y.length - commonStart };
}

const unit = "units";

/** Steps for the best method's next forecast and its accuracy. */
export function buildSteps(y, params, cmp) {
  const steps = [];
  const last = (arr, k) => arr.slice(Math.max(0, arr.length - k));
  const { periods, alpha, beta } = params;
  const best = cmp.best;
  if (!best) {
    return steps;
  }
  const n = y.length;
  if (best.id === "naive") {
    steps.push({ label: "Next forecast (naive)", formula: "F(next) = last actual",
      values: [{ name: "last actual", value: y[n - 1], unit }], value: best.future[0], unit });
  } else if (best.id === "ma") {
    steps.push({ label: `Next forecast (moving average of ${periods})`, formula: "F(next) = average of the last periods",
      values: last(y, periods).map((v, i) => ({ name: `period ${n - Math.min(periods, n) + i + 1}`, value: v, unit })), value: best.future[0], unit });
  } else if (best.id === "ses") {
    const prev = exponentialSmoothing(y.slice(0, -1), alpha).level;
    steps.push({ label: "Next forecast (exponential smoothing)", formula: "F(next) = alpha x last actual + (1 - alpha) x previous forecast",
      values: [{ name: "alpha", value: alpha }, { name: "last actual", value: y[n - 1], unit }, { name: "previous level", value: prev, unit }], value: best.future[0], unit });
  } else {
    const h = holt(y, alpha, beta);
    steps.push({ label: "Next forecast (Holt trend)", formula: "F(next) = level + trend",
      values: [{ name: "level", value: h.level, unit }, { name: "trend per period", value: h.trend, unit }], value: best.future[0], unit });
  }
  const m = best.measures;
  const errs = [];
  for (let t = cmp.commonStart; t < n; t += 1) {
    if (best.forecasts[t] !== null) {
      errs.push(Math.abs(y[t] - best.forecasts[t]));
    }
  }
  steps.push({ label: "Mean absolute deviation (MAD) of the best method", formula: "MAD = sum of |actual - forecast| / number of periods",
    values: [{ name: "sum of absolute errors", value: errs.reduce((a, b) => a + b, 0) }, { name: "periods compared", value: m.count }], value: m.mad, unit });
  steps.push({ label: "Bias of the best method", formula: "Bias = sum of (actual - forecast) / number of periods",
    values: [{ name: "periods compared", value: m.count }], value: m.bias, unit });
  return steps;
}

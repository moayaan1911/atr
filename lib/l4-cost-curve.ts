/**
 * Layer 4: what a rank place costs, and the market's rank-size law.
 *
 * The cost of one rank place is measured from the empirical cap density at each
 * depth, and modelled analytically from the fitted power law, so the curve can
 * be quoted at any rank and the residuals can be used as an anomaly signal.
 */

/** One depth band of the measured cost curve. */
export interface CostBand {
  from: number;
  to: number;
  places: number;
  medianUsd: number;
  maxUsd: number;
}

/** Least squares fit of log(cap) against log(position). */
export interface PowerLawFit {
  intercept: number;
  slope: number;
  r2: number;
  n: number;
}

/** Depth bands reported by the curve. */
export const COST_BANDS: [number, number][] = [
  [1, 10],
  [10, 50],
  [50, 100],
  [100, 250],
  [250, 500],
];

/**
 * Median of a numeric array, averaging the middle pair when the count is even.
 * @param values Numbers to summarise.
 * @returns The median, or 0 for an empty array.
 */
function medianOf(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length / 2;
  return sorted.length % 2
    ? sorted[(sorted.length - 1) / 2]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * Measures the USD gap between neighbouring ranks inside each depth band.
 * @param capsDescending Caps in rank order, highest first.
 * @returns One band per entry in COST_BANDS.
 */
export function costCurve(capsDescending: number[]): CostBand[] {
  return COST_BANDS.map(([from, to]) => {
    const slice = capsDescending.slice(from - 1, to);
    const gaps: number[] = [];
    for (let index = 0; index + 1 < slice.length; index += 1) {
      gaps.push(slice[index] - slice[index + 1]);
    }
    return {
      from,
      to,
      places: gaps.length,
      medianUsd: medianOf(gaps),
      maxUsd: gaps.reduce((most, gap) => Math.max(most, gap), 0),
    };
  });
}

/**
 * Least squares fit of log(cap) = intercept + slope * log(position).
 * @param capsDescending Caps in rank order, highest first.
 * @returns Fit parameters plus R squared, and the number of points used.
 */
export function fitPowerLaw(capsDescending: number[]): PowerLawFit {
  const xs: number[] = [];
  const ys: number[] = [];
  capsDescending.forEach((cap, index) => {
    if (cap > 0) {
      xs.push(Math.log(index + 1));
      ys.push(Math.log(cap));
    }
  });
  const n = xs.length;
  if (n < 2) return { intercept: 0, slope: 0, r2: 0, n };

  const meanX = xs.reduce((sum, value) => sum + value, 0) / n;
  const meanY = ys.reduce((sum, value) => sum + value, 0) / n;
  let covariance = 0;
  let varianceX = 0;
  for (let index = 0; index < n; index += 1) {
    covariance += (xs[index] - meanX) * (ys[index] - meanY);
    varianceX += (xs[index] - meanX) ** 2;
  }
  const slope = varianceX ? covariance / varianceX : 0;
  const intercept = meanY - slope * meanX;

  let total = 0;
  let residual = 0;
  for (let index = 0; index < n; index += 1) {
    const predicted = intercept + slope * xs[index];
    total += (ys[index] - meanY) ** 2;
    residual += (ys[index] - predicted) ** 2;
  }

  return { intercept, slope, r2: total ? 1 - residual / total : 0, n };
}

/**
 * Analytic cost of one rank place at a given rank, from the fitted law.
 * @param fit Power law fit.
 * @param rank Position to evaluate, 1 based.
 * @returns USD per rank place, as an absolute value.
 */
export function costPerPlaceAt(fit: PowerLawFit, rank: number): number {
  if (rank < 1) return 0;
  return Math.abs(
    Math.exp(fit.intercept) * fit.slope * Math.pow(rank, fit.slope - 1)
  );
}

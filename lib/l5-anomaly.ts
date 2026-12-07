/**
 * Layer 5: anomaly detection on reported supplies and on caps.
 *
 * Two independent signals, both computed from the response with no hand typed
 * ratio threshold. A modified Z score over the log supply ratio catches
 * reported figures that are far from the pack, and each coin's residual against
 * the market's rank-size law catches caps that do not belong where they sit.
 */

import type { CoinRow } from "./types.ts";
import type { PowerLawFit } from "./l4-cost-curve.ts";

/** Iglewicz and Hoaglin's cut off for a modified Z score. */
export const MODIFIED_Z_FLAG = 3.5;

/**
 * Disagreement of a factor of two or more between the reported figure and the
 * displayed one. The ratio distribution is tight, so the modified Z band flags
 * a large share of the book; this class is the one the UI treats as an anomaly.
 */
export const DISAGREEMENT_FACTOR = 2;

/** Scaling constant that makes MAD comparable to a standard deviation. */
export const MAD_SCALE = 0.6745;

/**
 * Median of a numeric array.
 * @param values Numbers to summarise.
 * @returns The median, or 0 for an empty array.
 */
export function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = sorted.length / 2;
  return sorted.length % 2
    ? sorted[(sorted.length - 1) / 2]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * Median absolute deviation from a centre.
 * @param values Numbers to summarise.
 * @param center Centre to deviate from, normally the median.
 * @returns The median absolute deviation.
 */
export function medianAbsoluteDeviation(values: number[], center: number): number {
  if (!values.length) return 0;
  return median(values.map((value) => Math.abs(value - center)));
}

/**
 * Modified Z score, robust to outliers in the input.
 * @param value Value to score.
 * @param center Median of the population.
 * @param mad Median absolute deviation of the population.
 * @returns The score, or 0 when the deviation is zero.
 */
export function modifiedZScore(value: number, center: number, mad: number): number {
  if (!mad) return 0;
  return (MAD_SCALE * (value - center)) / mad;
}

/** Counts produced by the anomaly pass. */
export interface AnomalySummary {
  scoredRatios: number;
  flaggedByZ: number;
  grossDisagreement: number;
  disagreementFactor: number;
  scoredResiduals: number;
  flaggedByResidual: number;
  threshold: number;
  ratioCenter: number;
  ratioMad: number;
  residualCenter: number;
  residualMad: number;
}

/**
 * Fills the anomaly fields on every row and returns the counts.
 * The reported supply ratio is scored on a log scale, because supply
 * disagreements are multiplicative rather than additive. Rows are updated in
 * place.
 * @param rows Rows from the rank matrix layer.
 * @param fit Power law fit over the same set.
 * @returns Anomaly counts plus the centres and deviations used.
 */
export function scoreAnomalies(rows: CoinRow[], fit: PowerLawFit): AnomalySummary {
  const ratioLogs: number[] = [];
  for (const row of rows) {
    if (row.hasReport && row.claimRatio && row.claimRatio > 0) {
      ratioLogs.push(Math.log10(row.claimRatio));
    }
  }
  const ratioCenter = median(ratioLogs);
  const ratioMad = medianAbsoluteDeviation(ratioLogs, ratioCenter);

  const residuals: number[] = [];
  for (const row of rows) {
    if (row.caps.rankable > 0) {
      const predicted =
        fit.intercept + fit.slope * Math.log(row.positions.rankable);
      residuals.push(Math.log(row.caps.rankable) - predicted);
    }
  }
  const residualCenter = median(residuals);
  const residualMad = medianAbsoluteDeviation(residuals, residualCenter);

  let flaggedByZ = 0;
  let flaggedByResidual = 0;
  let grossDisagreement = 0;

  rows.forEach((row) => {
    if (row.hasReport && row.claimRatio && row.claimRatio > 0) {
      row.modifiedZ = modifiedZScore(
        Math.log10(row.claimRatio),
        ratioCenter,
        ratioMad
      );
      row.anomalous = Math.abs(row.modifiedZ) > MODIFIED_Z_FLAG;
      if (row.anomalous) flaggedByZ += 1;
      if (
        row.claimRatio >= DISAGREEMENT_FACTOR ||
        row.claimRatio <= 1 / DISAGREEMENT_FACTOR
      ) {
        grossDisagreement += 1;
      }
    }

    if (row.caps.rankable > 0) {
      const predicted =
        fit.intercept + fit.slope * Math.log(row.positions.rankable);
      const residual = Math.log(row.caps.rankable) - predicted;
      // The score is needed to decide the flag and for nothing else, so it stays a
      // local instead of riding along in every row the client receives.
      const residualScore = modifiedZScore(residual, residualCenter, residualMad);
      row.residualAnomalous = Math.abs(residualScore) > MODIFIED_Z_FLAG;
      if (row.residualAnomalous) flaggedByResidual += 1;
    }
  });

  return {
    scoredRatios: ratioLogs.length,
    flaggedByZ,
    grossDisagreement,
    disagreementFactor: DISAGREEMENT_FACTOR,
    scoredResiduals: residuals.length,
    flaggedByResidual,
    threshold: MODIFIED_Z_FLAG,
    ratioCenter,
    ratioMad,
    residualCenter,
    residualMad,
  };
}

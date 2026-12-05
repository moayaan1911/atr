/**
 * Layer 8: report quality.
 *
 * Reported supplies that are suspiciously round are worth labelling, because a
 * figure that looks like a marketing number is less informative than a figure
 * read off a chain. Published guidance on digit analysis is explicit that
 * rounding alone is not fabrication, so this is a disclosure about the quality
 * of the number and never an accusation.
 */

import type { CmcCoin } from "./types.ts";
import { median } from "./l5-anomaly.ts";

/** Roundness of one reported supply. */
export interface RoundnessScore {
  id: number;
  symbol: string;
  rank: number;
  reportedSupply: string;
  digits: number;
  trailingZeros: number;
  roundness: number;
}

/**
 * Counts trailing zeros in each reported supply.
 *
 * A supply above `Number.MAX_SAFE_INTEGER` cannot survive JSON parsing intact,
 * so its last digits are an artifact of the number format rather than of the
 * figure the project published. Those coins are skipped and counted instead,
 * because a digit analysis on digits that no longer exist would be fiction.
 *
 * @param coins Coins from the response.
 * @returns Scores sorted by roundness, highest first, plus the skipped count.
 */
export function scoreRoundness(coins: CmcCoin[]): {
  scores: RoundnessScore[];
  unrepresentable: number;
} {
  const scored: RoundnessScore[] = [];
  let unrepresentable = 0;

  for (const coin of coins) {
    const supply = coin.self_reported_circulating_supply;
    if (!supply || supply <= 0 || !Number.isFinite(supply)) continue;
    if (!Number.isSafeInteger(Math.round(supply))) {
      unrepresentable += 1;
      continue;
    }
    const digits = BigInt(Math.round(supply)).toString();
    const trailing = digits.match(/0+$/);
    const trailingZeros = trailing ? trailing[0].length : 0;
    scored.push({
      id: coin.id,
      symbol: coin.symbol,
      rank: coin.cmc_rank,
      reportedSupply: digits,
      digits: digits.length,
      trailingZeros,
      roundness: digits.length ? trailingZeros / digits.length : 0,
    });
  }

  return {
    scores: scored.sort(
      (left, right) =>
        right.roundness - left.roundness || right.trailingZeros - left.trailingZeros
    ),
    unrepresentable,
  };
}

/**
 * Summarises the roundness pass for the report header.
 * @param scores Scores from scoreRoundness.
 * @param unrepresentable Supplies skipped because the number format cannot hold them.
 * @returns Scored count, skipped count, median roundness and the roundest supplies.
 */
export function summariseRoundness(
  scores: RoundnessScore[],
  unrepresentable = 0
): {
  scored: number;
  unrepresentable: number;
  median: number;
  leaders: RoundnessScore[];
} {
  return {
    scored: scores.length,
    unrepresentable,
    median: median(scores.map((score) => score.roundness)),
    leaders: scores.slice(0, 5),
  };
}

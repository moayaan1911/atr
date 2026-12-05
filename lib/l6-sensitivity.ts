/**
 * Layer 6: sensitivity bands.
 *
 * Every headline number is recomputed with reported supplies nudged by a fixed
 * step. This states a tolerance that is measured rather than assumed, and it
 * replaces any pretence of a confidence interval built on point estimates.
 */

import type { CmcCoin } from "./types.ts";
import { assignPositions } from "./l2-rank-matrix.ts";

/** Percentage steps applied to reported supplies, in both directions. */
export const SENSITIVITY_STEPS = [1, 5, 10];

/** Headline numbers recomputed under one perturbation. */
export interface SensitivityScenario {
  pct: number;
  direction: "up" | "down";
  moverCount: number;
  largestClimb: { symbol: string; places: number } | null;
  largestFall: { symbol: string; places: number } | null;
  unbackedUsd: number;
}

/** The full sensitivity pass. */
export interface SensitivityResult {
  scenarios: SensitivityScenario[];
  perCoin: {
    id: number;
    symbol: string;
    minPlaces: number;
    maxPlaces: number;
  }[];
}

/**
 * Recomputes the rank consequence under each perturbation step.
 * @param coins Coins from the response.
 * @returns One scenario per step and direction, plus each coin's range.
 */
export function runSensitivity(coins: CmcCoin[]): SensitivityResult {
  const tieKeys = coins.map((coin) => ({ rank: coin.cmc_rank, id: coin.id }));
  const rankableValues = coins.map((coin) => coin.quote?.USD?.market_cap ?? 0);
  const basePositions = assignPositions(rankableValues, tieKeys);
  const reported = coins.map((coin) => {
    const value = coin.self_reported_market_cap;
    return value !== null && value !== undefined && value > 0 ? value : null;
  });

  const perCoin = coins.map((coin, index) => ({
    id: coin.id,
    symbol: coin.symbol,
    minPlaces: Number.POSITIVE_INFINITY,
    maxPlaces: Number.NEGATIVE_INFINITY,
    basePosition: basePositions[index],
  }));

  const scenarios: SensitivityScenario[] = [];

  for (const pct of SENSITIVITY_STEPS) {
    for (const direction of ["up", "down"] as const) {
      const factor = direction === "up" ? 1 + pct / 100 : 1 - pct / 100;
      const values = coins.map((_, index) =>
        reported[index] === null ? rankableValues[index] : reported[index]! * factor
      );
      const positions = assignPositions(values, tieKeys);

      let moverCount = 0;
      let unbackedUsd = 0;
      let largestClimb: SensitivityScenario["largestClimb"] = null;
      let largestFall: SensitivityScenario["largestFall"] = null;

      coins.forEach((coin, index) => {
        const places = basePositions[index] - positions[index];
        if (places !== 0) moverCount += 1;
        if (places > 0 && (!largestClimb || places > largestClimb.places)) {
          largestClimb = { symbol: coin.symbol, places };
        }
        if (places < 0 && (!largestFall || places < largestFall.places)) {
          largestFall = { symbol: coin.symbol, places };
        }
        if (reported[index] !== null) {
          unbackedUsd += Math.max(
            rankableValues[index] - reported[index]! * factor,
            0
          );
        }
        const entry = perCoin[index];
        if (places < entry.minPlaces) entry.minPlaces = places;
        if (places > entry.maxPlaces) entry.maxPlaces = places;
      });

      scenarios.push({
        pct,
        direction,
        moverCount,
        largestClimb,
        largestFall,
        unbackedUsd,
      });
    }
  }

  return {
    scenarios,
    perCoin: perCoin.map(({ basePosition, ...rest }) => ({
      ...rest,
      minPlaces: Number.isFinite(rest.minPlaces) ? rest.minPlaces : 0,
      maxPlaces: Number.isFinite(rest.maxPlaces) ? rest.maxPlaces : 0,
      basePosition,
    })),
  };
}

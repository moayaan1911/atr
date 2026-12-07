/**
 * Layer 1: exact identities and logical contradictions.
 *
 * CMC's supply methodology states that each of its market caps is a supply
 * multiplied by price. Those statements are arithmetic, so they can be tested
 * against the response before anything else is computed. The same layer then
 * looks for numbers that cannot all be true at once, for example a reported
 * supply larger than the coin's own maximum supply.
 */

import type { CmcCoin } from "./types.ts";

/** Relative tolerance for the arithmetic identities, sized for float noise. */
export const IDENTITY_TOLERANCE = 1e-6;

/**
 * Relative tolerance for the caps CMC derives from a supply it rounds in the
 * response. Measured worst deviation in the capture is 1.4e-5.
 */
export const DERIVED_TOLERANCE = 1e-4;

/** A ceiling breach below this relative size is treated as rounding, not a violation. */
export const ROUNDING_TOLERANCE = 0.0001;

/** One identity compared against a raw field pair. */
export interface IdentityCheck {
  name: string;
  formula: string;
  checked: number;
  skipped: number;
  mismatches: {
    symbol: string;
    id: number;
    expected: number;
    actual: number;
    relativeDeviation: number;
  }[];
  passes: boolean;
}

/** The kinds of internal contradiction this layer looks for. */
export type ContradictionKind =
  | "reportedAboveMax"
  | "reportedAboveTotal"
  | "cmcAboveMax";

/** One contradiction between two numbers in the same response. */
export interface Contradiction {
  symbol: string;
  id: number;
  rank: number;
  kind: ContradictionKind;
  field: string;
  ceiling: string;
  value: number;
  ceilingValue: number;
  breachPct: number;
  severity: "rounding" | "real";
}

/**
 * Relative gap between two numbers, guarding against a zero denominator.
 * @param actual Value taken from the response.
 * @param expected Value implied by the identity.
 * @returns Relative deviation, or Infinity when the expected value is zero.
 */
export function relativeDeviation(actual: number, expected: number): number {
  if (expected === 0) return actual === 0 ? 0 : Number.POSITIVE_INFINITY;
  return Math.abs(actual - expected) / Math.abs(expected);
}

/**
 * Tests one supply-times-price identity across every coin in the response.
 * @param coins Coins from the response.
 * @param name Human readable identity name.
 * @param formula The identity as written for the drilldown.
 * @param supplyOf Supply field the identity claims is used.
 * @param capOf Cap field the identity claims is produced.
 * @param coinField Field name a reader can look up.
 * @returns The check result, including every mismatch and a pass flag.
 */
function runIdentity(
  coins: CmcCoin[],
  name: string,
  formula: string,
  supplyOf: (coin: CmcCoin) => number | null,
  capOf: (coin: CmcCoin) => number | null,
  coinField: string,
  tolerance: number = IDENTITY_TOLERANCE
): IdentityCheck {
  let checked = 0;
  let skipped = 0;
  const mismatches: IdentityCheck["mismatches"] = [];

  for (const coin of coins) {
    const price = coin.quote?.USD?.price ?? 0;
    const supply = supplyOf(coin);
    const cap = capOf(coin);
    if (!price || supply === null || cap === null || cap === 0) {
      skipped += 1;
      continue;
    }
    checked += 1;
    const expected = supply * price;
    const deviation = relativeDeviation(cap, expected);
    if (deviation > tolerance) {
      mismatches.push({
        symbol: coin.symbol,
        id: coin.id,
        expected,
        actual: cap,
        relativeDeviation: deviation,
      });
    }
  }

  return {
    name,
    formula: `${coinField}: ${formula}`,
    checked,
    skipped,
    mismatches,
    passes: mismatches.length === 0,
  };
}

/**
 * Runs CMC's four supply times price identities against the response.
 * @param coins Coins from the response.
 * @returns One check per identity, in the order CMC's methodology lists them.
 */
export function checkIdentities(coins: CmcCoin[]): IdentityCheck[] {
  return [
    runIdentity(
      coins,
      "Circulating Market Cap",
      "market_cap = circulating_supply x price",
      (coin) => coin.circulating_supply ?? null,
      (coin) => coin.quote?.USD?.market_cap ?? null,
      "quote.USD.market_cap"
    ),
    runIdentity(
      coins,
      "Minted Market Cap",
      "minted_market_cap = total_supply x price",
      (coin) => coin.total_supply ?? null,
      (coin) => coin.minted_market_cap ?? null,
      "minted_market_cap",
      DERIVED_TOLERANCE
    ),
    runIdentity(
      coins,
      "Fully Diluted Valuation",
      "fully_diluted_market_cap = max_supply x price, falling back to total_supply x price",
      (coin) => coin.max_supply ?? coin.total_supply ?? null,
      (coin) => coin.quote?.USD?.fully_diluted_market_cap ?? null,
      "quote.USD.fully_diluted_market_cap",
      DERIVED_TOLERANCE
    ),
    runIdentity(
      coins,
      "Self reported cap",
      "self_reported_market_cap = self_reported_circulating_supply x price",
      (coin) => coin.self_reported_circulating_supply ?? null,
      (coin) => coin.self_reported_market_cap ?? null,
      "self_reported_market_cap"
    ),
  ];
}

/**
 * Finds numbers inside the response that cannot all be true at the same time.
 * @param coins Coins from the response.
 * @returns Every breach, with rounding level breaches labelled separately.
 */
export function checkContradictions(coins: CmcCoin[]): Contradiction[] {
  const found: Contradiction[] = [];

  const record = (
    coin: CmcCoin,
    kind: ContradictionKind,
    field: string,
    ceiling: string,
    value: number,
    ceilingValue: number
  ) => {
    // Every call site only records against a ceiling that exists, so this is local
    // insurance rather than a live path: the division below cannot produce a non
    // finite number even if a future caller forgets its own guard.
    if (ceilingValue === 0) return;
    const breachPct = ((value - ceilingValue) / ceilingValue) * 100;
    found.push({
      symbol: coin.symbol,
      id: coin.id,
      rank: coin.cmc_rank,
      kind,
      field,
      ceiling,
      value,
      ceilingValue,
      breachPct,
      severity: breachPct < ROUNDING_TOLERANCE * 100 ? "rounding" : "real",
    });
  };

  for (const coin of coins) {
    const reported = coin.self_reported_circulating_supply ?? 0;
    if (reported && coin.max_supply && reported > coin.max_supply) {
      record(
        coin,
        "reportedAboveMax",
        "self_reported_circulating_supply",
        "max_supply",
        reported,
        coin.max_supply
      );
    }
    if (reported && coin.total_supply && reported > coin.total_supply) {
      record(
        coin,
        "reportedAboveTotal",
        "self_reported_circulating_supply",
        "total_supply",
        reported,
        coin.total_supply
      );
    }
    if (
      coin.circulating_supply &&
      coin.max_supply &&
      coin.circulating_supply > coin.max_supply
    ) {
      record(
        coin,
        "cmcAboveMax",
        "circulating_supply",
        "max_supply",
        coin.circulating_supply,
        coin.max_supply
      );
    }
  }

  return found.sort((a, b) => b.breachPct - a.breachPct);
}

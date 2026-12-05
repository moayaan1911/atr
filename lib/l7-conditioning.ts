/**
 * Layer 7: conditioning.
 *
 * An unconditional average hides the shape of the data. A stablecoin and an
 * illiquid altcoin do not report supply the same way, and turnover separates
 * the two ends of the table, so every headline number can be read per segment.
 */

import type { CoinRow } from "./types.ts";
import { median } from "./l5-anomaly.ts";

/** Aggregate numbers for one slice of the scanned set. */
export interface Segment {
  key: string;
  coins: number;
  withReport: number;
  movers: number;
  unbackedUsd: number;
  medianClaimRatio: number | null;
}

/**
 * Reduces a set of rows to one segment summary.
 * @param key Segment label.
 * @param rows Rows in the segment.
 * @returns Coins, coverage, movers, unbacked USD and the median ratio.
 */
function summarise(key: string, rows: CoinRow[]): Segment {
  const ratios: number[] = [];
  let withReport = 0;
  let movers = 0;
  let unbackedUsd = 0;

  for (const row of rows) {
    if (row.hasReport) {
      withReport += 1;
      if (row.claimRatio !== null) ratios.push(row.claimRatio);
    }
    if (row.placesMoved !== 0) movers += 1;
    unbackedUsd += row.unbackedUsd;
  }

  return {
    key,
    coins: rows.length,
    withReport,
    movers,
    unbackedUsd,
    medianClaimRatio: ratios.length ? median(ratios) : null,
  };
}

/**
 * Splits the set into stablecoins and everything else.
 * @param rows Rows from the rank matrix layer.
 * @returns Two segments.
 */
export function segmentByTag(rows: CoinRow[]): Segment[] {
  return [
    summarise("stablecoin", rows.filter((row) => row.stablecoin)),
    summarise("everything else", rows.filter((row) => !row.stablecoin)),
  ];
}

/** Turnover thresholds as a fraction of market cap per day. */
export const TURNOVER_HIGH = 0.1;
/** Lower turnover threshold. */
export const TURNOVER_MID = 0.01;

/**
 * Splits the set by daily turnover relative to market cap.
 * @param rows Rows from the rank matrix layer.
 * @returns Three segments.
 */
export function segmentByTurnover(rows: CoinRow[]): Segment[] {
  const high = rows.filter((row) => row.turnover24h >= TURNOVER_HIGH);
  const mid = rows.filter(
    (row) => row.turnover24h < TURNOVER_HIGH && row.turnover24h >= TURNOVER_MID
  );
  const low = rows.filter((row) => row.turnover24h < TURNOVER_MID);

  return [
    summarise("turnover high, 10 percent of cap or more", high),
    summarise("turnover mid, 1 to 10 percent", mid),
    summarise("turnover low, under 1 percent", low),
  ];
}

/** A coin listed on fewer than this many venues is treated as thinly traded. */
export const PAIRS_THIN = 25;
/** A coin listed on at least this many venues is treated as broadly traded. */
export const PAIRS_BROAD = 200;

/**
 * Splits the set by how many venues the coin trades on.
 * @param rows Rows from the rank matrix layer.
 * @returns Three segments.
 */
export function segmentByPairs(rows: CoinRow[]): Segment[] {
  const thin = rows.filter((row) => row.marketPairs < PAIRS_THIN);
  const broad = rows.filter((row) => row.marketPairs >= PAIRS_BROAD);
  const normal = rows.filter(
    (row) => row.marketPairs >= PAIRS_THIN && row.marketPairs < PAIRS_BROAD
  );

  return [
    summarise("venues thin, under 25 pairs", thin),
    summarise("venues normal, 25 to 199 pairs", normal),
    summarise("venues broad, 200 pairs or more", broad),
  ];
}

/**
 * Layer 2: the four cap bases and the rank matrix.
 *
 * CMC names four market caps for the same asset. This layer reads all four off
 * one response, then ranks the scanned set under each basis so the places a
 * basis is worth can be read per coin. Coins with no reported figure stay on
 * the cap CMC ranks by, which is the honest default rather than a zero.
 */

import type { CapBasis, CapValues, CmcCoin, CoinRow } from "./types.ts";

/** Basis order used everywhere, matching CMC's methodology page. */
export const CAP_BASES: CapBasis[] = [
  "rankable",
  "minted",
  "fullyDiluted",
  "selfReported",
];

/**
 * The CMC definition and the exact field path behind each cap basis, so every
 * number the UI prints can name where it came from without a lookup table
 * living in a component.
 */
export const CAP_META: Record<
  CapBasis,
  { label: string; definition: string; fieldPath: string }
> = {
  rankable: {
    label: "Circulating Market Cap",
    definition: "public float x price, the cap CMC ranks by",
    fieldPath: "quote.USD.market_cap = circulating_supply x quote.USD.price",
  },
  minted: {
    label: "Minted Market Cap",
    definition: "total supply net of burns x price",
    fieldPath: "minted_market_cap = total_supply x quote.USD.price",
  },
  fullyDiluted: {
    label: "Fully Diluted Valuation",
    definition: "maximum supply x price, falling back to total supply",
    fieldPath:
      "quote.USD.fully_diluted_market_cap = max_supply x quote.USD.price, or total_supply where there is no max supply",
  },
  selfReported: {
    label: "Self reported figure",
    definition: "the supply the project reports about itself",
    fieldPath:
      "self_reported_market_cap = self_reported_circulating_supply x quote.USD.price",
  },
};

/**
 * Reads the four cap values for one coin, treating 0 as absent.
 * @param coin Coin from the response.
 * @returns Cap values, null where that basis has nothing of its own.
 */
export function readCaps(coin: CmcCoin): CapValues {
  const usd = coin.quote?.USD;
  const selfReported =
    coin.self_reported_market_cap && coin.self_reported_market_cap > 0
      ? coin.self_reported_market_cap
      : null;
  const minted =
    coin.minted_market_cap && coin.minted_market_cap > 0
      ? coin.minted_market_cap
      : null;
  const fullyDiluted =
    usd?.fully_diluted_market_cap && usd.fully_diluted_market_cap > 0
      ? usd.fully_diluted_market_cap
      : null;

  return {
    rankable: usd?.market_cap ?? 0,
    minted,
    fullyDiluted,
    selfReported,
  };
}

/**
 * Value used when ranking on a basis, falling back to the rankable cap.
 * @param caps Cap values for the coin.
 * @param basis Basis being ranked on.
 * @returns The value to rank on.
 */
export function effectiveCap(caps: CapValues, basis: CapBasis): number {
  const value = caps[basis];
  return value === null || value === undefined ? caps.rankable : value;
}

/**
 * Assigns dense positions to values, newest tie rules first.
 * Ties break on value, then on `cmc_rank`, then on `id`, so the same input
 * always produces the same ordering.
 * @param values Values to rank, higher is better.
 * @param tieKeys Rank and id used to break ties.
 * @returns Position per input index, 1 based.
 */
export function assignPositions(
  values: number[],
  tieKeys: { rank: number; id: number }[]
): number[] {
  const order = values.map((value, index) => ({ value, index }));
  order.sort((a, b) => {
    if (b.value !== a.value) return b.value - a.value;
    const rankA = tieKeys[a.index].rank;
    const rankB = tieKeys[b.index].rank;
    if (rankA !== rankB) return rankA - rankB;
    return tieKeys[a.index].id - tieKeys[b.index].id;
  });
  const positions = new Array<number>(values.length);
  order.forEach((entry, position) => {
    positions[entry.index] = position + 1;
  });
  return positions;
}

/**
 * Builds the scored rows: four caps, four positions, and the derived numbers.
 * @param coins Coins from the response.
 * @returns One row per coin, in response order.
 */
export function buildRows(coins: CmcCoin[]): CoinRow[] {
  const caps = coins.map(readCaps);
  const tieKeys = coins.map((coin) => ({
    rank: coin.cmc_rank,
    id: coin.id,
  }));

  const positionsByBasis = new Map<CapBasis, number[]>();
  for (const basis of CAP_BASES) {
    const values = caps.map((entry) => effectiveCap(entry, basis));
    positionsByBasis.set(basis, assignPositions(values, tieKeys));
  }

  return coins.map((coin, index) => {
    const entry = caps[index];
    const positions = {
      rankable: positionsByBasis.get("rankable")![index],
      minted: positionsByBasis.get("minted")![index],
      fullyDiluted: positionsByBasis.get("fullyDiluted")![index],
      selfReported: positionsByBasis.get("selfReported")![index],
    };
    const reported = entry.selfReported;
    const volume = coin.quote?.USD?.volume_24h ?? 0;
    const tags = coin.tags ?? [];

    return {
      id: coin.id,
      symbol: coin.symbol,
      name: coin.name,
      rank: coin.cmc_rank,
      hasReport: reported !== null,
      caps: entry,
      positions,
      placesMoved: positions.rankable - positions.selfReported,
      // A zero displayed cap leaves this ratio undefined. It becomes null rather
      // than Infinity, so a non finite number never enters the payload, and it is
      // guarded the same way turnover24h below is.
      claimRatio: reported === null || entry.rankable <= 0 ? null : reported / entry.rankable,
      rankOutOfOrder: coin.cmc_rank !== positions.rankable,
      unbackedUsd: reported === null ? 0 : Math.max(entry.rankable - reported, 0),
      claimInflationUsd: reported === null ? 0 : Math.max(reported - entry.rankable, 0),
      stablecoin: tags.some((tag) => tag.toLowerCase() === "stablecoin"),
      turnover24h: entry.rankable > 0 ? volume / entry.rankable : 0,
      marketPairs: coin.num_market_pairs ?? 0,
      modifiedZ: null,
      anomalous: false,
      residualAnomalous: false,
      roundness: null,
    };
  });
}

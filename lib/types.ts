/**
 * Raw CoinMarketCap response types plus the shapes this audit produces.
 *
 * Field names mirror the live payload exactly, so any number on screen can be
 * traced back to the response it came from.
 */

/** Quote block for a single currency, US dollar leg. */
export interface CmcQuote {
  price: number;
  volume_24h: number;
  market_cap: number;
  fully_diluted_market_cap: number;
  market_cap_dominance: number;
  last_updated: string;
}

/** Quote container keyed by fiat symbol. */
export interface CmcQuoteSet {
  USD: CmcQuote;
}

/** One cryptocurrency as returned by listings latest. */
export interface CmcCoin {
  id: number;
  name: string;
  symbol: string;
  slug: string;
  cmc_rank: number;
  circulating_supply: number;
  total_supply: number | null;
  max_supply: number | null;
  infinite_supply: boolean;
  date_added: string;
  num_market_pairs: number;
  minted_market_cap: number;
  self_reported_circulating_supply: number | null;
  self_reported_market_cap: number | null;
  tags: string[];
  quote: CmcQuoteSet;
}

/** Status block of the response. */
export interface CmcStatus {
  timestamp: string;
  error_code: number;
  credit_count: number;
  total_count: number;
  elapsed: number;
}

/** Full listings latest response. */
export interface CmcListingsResponse {
  status: CmcStatus;
  data: CmcCoin[];
}

/** The four cap bases CMC defines for the same asset. */
export type CapBasis = "rankable" | "minted" | "fullyDiluted" | "selfReported";

/** Cap values for one coin, null where that basis has no value of its own. */
export interface CapValues {
  rankable: number;
  minted: number | null;
  fullyDiluted: number | null;
  selfReported: number | null;
}

/** One scored coin, every derived number traceable to a raw field. */
export interface CoinRow {
  id: number;
  symbol: string;
  name: string;
  rank: number;
  hasReport: boolean;
  caps: CapValues;
  positions: Record<CapBasis, number>;
  placesMoved: number;
  claimRatio: number | null;
  unbackedUsd: number;
  claimInflationUsd: number;
  tags: string[];
  stablecoin: boolean;
  turnover24h: number;
  marketPairs: number;
  modifiedZ: number | null;
  anomalous: boolean;
  residualZ: number;
  residualAnomalous: boolean;
  rankOutOfOrder: boolean;
  roundness: number | null;
}

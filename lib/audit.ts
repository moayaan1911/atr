/**
 * One deterministic audit pass over a listings response.
 *
 * Composes the eight layers in order and returns everything the UI and the tests
 * need. Nothing here reads the clock or the network: the only time value in the
 * result is the timestamp the API itself returned.
 */

import type { CmcListingsResponse } from "./types.ts";
import {
  checkContradictions,
  checkIdentities,
  type Contradiction,
  type ContradictionKind,
  type IdentityCheck,
} from "./l1-invariants.ts";
import { buildRows, CAP_META, effectiveCap } from "./l2-rank-matrix.ts";
import {
  kendallTauB,
  spearmanFootrule,
  type FootruleResult,
  type KendallResult,
} from "./l3-rank-distance.ts";
import {
  costCurve,
  costPerPlaceAt,
  fitPowerLaw,
  type CostBand,
  type PowerLawFit,
} from "./l4-cost-curve.ts";
import { scoreAnomalies, type AnomalySummary } from "./l5-anomaly.ts";
import { runSensitivity, type SensitivityResult } from "./l6-sensitivity.ts";
import {
  segmentByPairs,
  segmentByTag,
  segmentByTurnover,
  type Segment,
} from "./l7-conditioning.ts";
import {
  scoreRoundness,
  summariseRoundness,
  type RoundnessScore,
} from "./l8-quality.ts";

/** Response level facts, straight from the API status block. */
export interface AuditMeta {
  timestamp: string;
  creditCount: number;
  totalCount: number;
  scanned: number;
  elapsedMs: number;
}

/** A single rank move, named. */
export interface MoveSummary {
  symbol: string;
  places: number;
}

/** Everything the headline band and the panels read. */
export interface AuditSummary {
  withReport: number;
  withoutReport: number;
  movers: number;
  moversAny: number;
  stablecoins: number;
  unbackedUsd: number;
  unbackedCoins: number;
  claimInflationUsd: number;
  largestClimb: MoveSummary | null;
  largestFall: MoveSummary | null;
  topFiftyClimbers: number;
  rankOrderMismatch: {
    count: number;
    maxDisplacement: number;
    examples: { symbol: string; rank: number; capPosition: number }[];
  };
  rankDistance: { footrule: FootruleResult; kendall: KendallResult };
  costCurve: CostBand[];
  costPerPlace: { rank10: number; rank100: number; rank500: number };
  powerLaw: PowerLawFit;
  anomalies: AnomalySummary;
  sensitivity: SensitivityResult;
  segments: { tag: Segment[]; turnover: Segment[]; pairs: Segment[] };
  roundness: {
    scored: number;
    unrepresentable: number;
    median: number;
    leaders: RoundnessScore[];
  };
  contradictions: {
    total: number;
    real: number;
    rounding: number;
    byKind: Partial<Record<ContradictionKind, number>>;
  };
}

/** The complete result of one audit pass. */
export interface AuditResult {
  meta: AuditMeta;
  rows: ReturnType<typeof buildRows>;
  summary: AuditSummary;
  identities: IdentityCheck[];
  contradictions: Contradiction[];
  capMeta: typeof CAP_META;
}

/**
 * Runs every layer over one response.
 * @param response Raw listings response, in the shape CMC returns.
 * @returns Rows, summary, identity checks and contradictions.
 */
export function audit(response: CmcListingsResponse): AuditResult {
  const coins = response.data ?? [];
  const rows = buildRows(coins);

  const capsDescending = rows
    .map((row) => row.caps.rankable)
    .sort((left, right) => right - left);
  const powerLaw = fitPowerLaw(capsDescending);
  const curve = costCurve(capsDescending);
  const anomalies = scoreAnomalies(rows, powerLaw);

  const roundnessPass = scoreRoundness(coins);
  const roundnessById = new Map(
    roundnessPass.scores.map((score) => [score.id, score.roundness])
  );
  rows.forEach((row) => {
    row.roundness = roundnessById.get(row.id) ?? null;
  });

  const identities = checkIdentities(coins);
  const contradictions = checkContradictions(coins);

  let withReport = 0;
  let stablecoins = 0;
  let movers = 0;
  let moversAny = 0;
  let topFiftyClimbers = 0;
  let unbackedUsd = 0;
  let unbackedCoins = 0;
  let claimInflationUsd = 0;
  let rankOrderCount = 0;
  let rankOrderMax = 0;
  const rankOrderExamples: { symbol: string; rank: number; capPosition: number }[] = [];
  let largestClimb: MoveSummary | null = null;
  let largestFall: MoveSummary | null = null;

  for (const row of rows) {
    if (row.hasReport) withReport += 1;
    if (row.stablecoin) stablecoins += 1;
    if (row.placesMoved !== 0) {
      moversAny += 1;
      if (row.hasReport) movers += 1;
    }
    if (row.hasReport && row.positions.rankable <= 50 && row.placesMoved > 0) {
      topFiftyClimbers += 1;
    }
    claimInflationUsd += row.claimInflationUsd;
    if (row.unbackedUsd > 0) {
      unbackedUsd += row.unbackedUsd;
      unbackedCoins += 1;
    }
    const displacement = Math.abs(row.rank - row.positions.rankable);
    if (displacement > 0) {
      rankOrderCount += 1;
      if (displacement > rankOrderMax) rankOrderMax = displacement;
      rankOrderExamples.push({
        symbol: row.symbol,
        rank: row.rank,
        capPosition: row.positions.rankable,
      });
    }
    if (
      row.placesMoved > 0 &&
      (!largestClimb || row.placesMoved > largestClimb.places)
    ) {
      largestClimb = { symbol: row.symbol, places: row.placesMoved };
    }
    if (
      row.placesMoved < 0 &&
      (!largestFall || row.placesMoved < largestFall.places)
    ) {
      largestFall = { symbol: row.symbol, places: row.placesMoved };
    }
  }

  const byKind: Partial<Record<ContradictionKind, number>> = {};
  let real = 0;
  let rounding = 0;
  for (const entry of contradictions) {
    byKind[entry.kind] = (byKind[entry.kind] ?? 0) + 1;
    if (entry.severity === "real") real += 1;
    else rounding += 1;
  }

  const rankableValues = rows.map((row) => row.caps.rankable);
  const reportValues = rows.map((row) => effectiveCap(row.caps, "selfReported"));

  return {
    meta: {
      timestamp: response.status?.timestamp ?? "",
      creditCount: response.status?.credit_count ?? 0,
      totalCount: response.status?.total_count ?? 0,
      scanned: coins.length,
      elapsedMs: response.status?.elapsed ?? 0,
    },
    rows,
    identities,
    contradictions,
    capMeta: CAP_META,
    summary: {
      withReport,
      withoutReport: rows.length - withReport,
      movers,
      moversAny,
      stablecoins,
      unbackedUsd,
      unbackedCoins,
      claimInflationUsd,
      largestClimb,
      largestFall,
      topFiftyClimbers,
      rankOrderMismatch: {
        count: rankOrderCount,
        maxDisplacement: rankOrderMax,
        examples: rankOrderExamples
          .sort(
            (left, right) =>
              Math.abs(right.rank - right.capPosition) -
              Math.abs(left.rank - left.capPosition)
          )
          .slice(0, 5),
      },
      rankDistance: {
        footrule: spearmanFootrule(rankableValues, reportValues),
        kendall: kendallTauB(rankableValues, reportValues),
      },
      costCurve: curve,
      costPerPlace: {
        rank10: costPerPlaceAt(powerLaw, 10),
        rank100: costPerPlaceAt(powerLaw, 100),
        rank500: costPerPlaceAt(powerLaw, 500),
      },
      powerLaw,
      anomalies,
      sensitivity: runSensitivity(coins),
      segments: {
        tag: segmentByTag(rows),
        turnover: segmentByTurnover(rows),
        pairs: segmentByPairs(rows),
      },
      roundness: summariseRoundness(
        roundnessPass.scores,
        roundnessPass.unrepresentable
      ),
      contradictions: {
        total: contradictions.length,
        real,
        rounding,
        byKind,
      },
    },
  };
}

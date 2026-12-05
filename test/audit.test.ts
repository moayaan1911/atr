/**
 * Tests for the audit engine, run against the committed capture.
 *
 * Node's built in test runner, no extra dependencies:
 *   node --test test/audit.test.ts
 *
 * Every expected value here was read off the capture described in
 * docs/data-contract.md. If the data changes, these tests are the tripwire.
 *
 * Rank convention in this codebase is high value equals low rank, so midranks
 * for values [10, 10, 20] are [2.5, 2.5, 1].
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import type { CmcListingsResponse } from "../lib/types.ts";
import { audit } from "../lib/audit.ts";
import { assignPositions } from "../lib/l2-rank-matrix.ts";
import { kendallTauB, midranks, spearmanFootrule } from "../lib/l3-rank-distance.ts";

const here = dirname(fileURLToPath(import.meta.url));
const fixturePath = join(here, "..", "fixtures", "listings-500.json");
const raw = JSON.parse(readFileSync(fixturePath, "utf8")) as CmcListingsResponse;
const result = audit(raw);
const { summary } = result;

/** Finds one row by symbol. */
const row = (symbol: string) => {
  const found = result.rows.find((entry) => entry.symbol === symbol);
  assert.ok(found, `row for ${symbol} should exist`);
  return found;
};

test("meta comes straight from the response status block", () => {
  assert.equal(result.meta.scanned, 500);
  assert.equal(result.meta.creditCount, 2);
  assert.equal(result.meta.totalCount, 7763);
  assert.equal(result.meta.timestamp, "2026-12-05T12:07:27.848Z");
});

test("all four supply times price identities hold", () => {
  assert.equal(result.identities.length, 4);
  for (const check of result.identities) {
    assert.equal(
      check.mismatches.length,
      0,
      `${check.name} should have no mismatch at its tolerance`
    );
    assert.equal(check.passes, true);
  }
  assert.deepEqual(
    result.identities.map((check) => check.checked),
    [500, 499, 499, 330]
  );
});

test("coverage and movement counts match the contract", () => {
  assert.equal(summary.withReport, 330);
  assert.equal(summary.withoutReport, 170);
  assert.equal(summary.movers, 327);
  assert.equal(summary.moversAny, 496);
  assert.equal(summary.stablecoins > 0, true);
});

test("worked examples keep their positions", () => {
  const smart = row("SMART");
  assert.equal(smart.positions.rankable, 471);
  assert.equal(smart.positions.selfReported, 8);
  assert.equal(smart.placesMoved, 463);

  const aleo = row("ALEO");
  assert.equal(aleo.positions.rankable, 367);
  assert.equal(aleo.positions.selfReported, 14);
  assert.equal(aleo.placesMoved, 353);

  const usdg = row("USDG");
  assert.equal(usdg.positions.rankable, 27);
  assert.equal(usdg.positions.selfReported, 482);
  assert.equal(usdg.placesMoved, -455);
});

test("unbacked displayed cap totals about 32 billion", () => {
  assert.equal(summary.unbackedCoins, 169);
  assert.ok(summary.unbackedUsd > 31e9 && summary.unbackedUsd < 33e9);
  assert.equal(summary.topFiftyClimbers, 3);
});

test("contradictions are split into real breaches and rounding noise", () => {
  assert.equal(summary.contradictions.real, 20);
  assert.equal(summary.contradictions.rounding, 22);
  assert.equal(summary.contradictions.total, 42);
  assert.deepEqual(summary.contradictions.byKind, {
    reportedAboveTotal: 34,
    reportedAboveMax: 7,
    cmcAboveMax: 1,
  });

  const snx = result.contradictions.find((entry) => entry.symbol === "SNX");
  assert.ok(snx, "SNX carries a CMC supply above its own max supply");
  assert.equal(snx.kind, "cmcAboveMax");
  assert.equal(snx.severity, "real");

  const ar = result.contradictions.find(
    (entry) => entry.symbol === "AR" && entry.kind === "reportedAboveTotal"
  );
  assert.ok(ar, "AR reported supply is far above its total supply");
  assert.ok(ar.breachPct > 1e12);
});

test("the rank field and the cap order disagree for most of the book", () => {
  assert.equal(summary.rankOrderMismatch.count, 382);
  assert.ok(summary.rankOrderMismatch.maxDisplacement >= 1);
  assert.equal(summary.rankOrderMismatch.examples.length > 0, true);
  for (const example of summary.rankOrderMismatch.examples) {
    assert.notEqual(example.rank, example.capPosition);
  }
});

test("rank cost falls steeply with depth", () => {
  assert.equal(summary.costCurve.length, 5);
  const medians = summary.costCurve.map((band) => band.medianUsd);
  for (let index = 1; index < medians.length; index += 1) {
    assert.ok(
      medians[index] < medians[index - 1],
      "cost per place must fall with depth"
    );
  }
  const expected = [10201.52e6, 96.0e6, 10.76e6, 0.77e6, 0.1e6];
  expected.forEach((value, index) => {
    const tolerance = value * 0.1;
    assert.ok(
      Math.abs(medians[index] - value) <= tolerance,
      `band ${index} median ${medians[index]} should be near ${value}`
    );
  });
});

test("the rank-size power law matches the contract fit", () => {
  assert.equal(summary.powerLaw.n, 500);
  assert.ok(Math.abs(summary.powerLaw.intercept - 27.3818) < 0.05);
  assert.ok(Math.abs(summary.powerLaw.slope + 1.6981) < 0.01);
  assert.ok(Math.abs(summary.powerLaw.r2 - 0.9964) < 0.005);
  assert.ok(summary.costPerPlace.rank10 > summary.costPerPlace.rank500);
});

test("anomaly detection scores every reported supply and flags the extremes", () => {
  assert.equal(summary.anomalies.scoredRatios, 330);
  assert.equal(summary.anomalies.threshold, 3.5);
  assert.equal(summary.anomalies.flaggedByZ, 134);
  assert.equal(summary.anomalies.grossDisagreement, 56);
  assert.equal(summary.anomalies.disagreementFactor, 2);
  assert.equal(summary.anomalies.scoredResiduals, 500);
  assert.equal(row("AR").anomalous, true);
  assert.equal(row("OKB").claimRatio !== null, true);
  assert.ok((row("OKB").claimRatio ?? 0) > 10);
});

test("rank distance is computed on midranks", () => {
  assert.equal(summary.rankDistance.footrule.raw, 17060);
  assert.equal(summary.rankDistance.footrule.maximum, 125000);
  assert.ok(Math.abs(summary.rankDistance.footrule.normalized - 0.13648) < 1e-5);
  assert.ok(Math.abs(summary.rankDistance.kendall.tauB - 0.811) < 1e-3);
  assert.equal(summary.rankDistance.kendall.concordant, 112961);
  assert.equal(summary.rankDistance.kendall.discordant, 11789);
  assert.equal(summary.rankDistance.kendall.pairs, (500 * 499) / 2);

  const kendall = summary.rankDistance.kendall;
  assert.equal(
    kendall.concordant +
      kendall.discordant +
      kendall.tiePairsLeft +
      kendall.tiePairsRight,
    kendall.pairs,
    "every pair must be counted once, and only once"
  );
});

test("a missing report never becomes a zero", () => {
  for (const entry of result.rows) {
    if (!entry.hasReport) {
      assert.equal(entry.claimRatio, null);
      assert.equal(entry.unbackedUsd, 0);
      assert.equal(entry.modifiedZ, null);
      assert.equal(entry.anomalous, false);
    }
  }
});

test("sensitivity bands cover three steps in both directions", () => {
  assert.equal(summary.sensitivity.scenarios.length, 6);
  assert.deepEqual(
    summary.sensitivity.scenarios.map((scenario) => scenario.pct),
    [1, 1, 5, 5, 10, 10]
  );
  assert.equal(summary.sensitivity.perCoin.length, 500);
  for (const scenario of summary.sensitivity.scenarios) {
    assert.equal(typeof scenario.moverCount, "number");
    assert.ok(scenario.unbackedUsd >= 0);
  }
});

test("roundness is a disclosure and stays inside its bounds", () => {
  assert.equal(summary.roundness.scored, 328);
  assert.equal(summary.roundness.unrepresentable, 2);
  assert.equal(summary.roundness.scored + summary.roundness.unrepresentable, 330);
  assert.ok(summary.roundness.median >= 0 && summary.roundness.median <= 1);
  for (const leader of summary.roundness.leaders) {
    assert.ok(leader.roundness >= 0 && leader.roundness <= 1);
    assert.ok(leader.trailingZeros <= leader.digits);
    assert.ok(Number.isSafeInteger(Number(leader.reportedSupply)));
  }
  assert.equal(row("AR").roundness, null);
});

test("segments partition the whole scanned set", () => {
  const total = (segments: { coins: number }[]) =>
    segments.reduce((sum, segment) => sum + segment.coins, 0);
  assert.equal(total(summary.segments.tag), 500);
  assert.equal(total(summary.segments.turnover), 500);
  assert.equal(total(summary.segments.pairs), 500);
});

test("every cap basis carries the CMC definition and its field path", () => {
  const bases = Object.keys(result.capMeta);
  assert.deepEqual(bases.sort(), [
    "fullyDiluted",
    "minted",
    "rankable",
    "selfReported",
  ]);
  for (const basis of Object.values(result.capMeta)) {
    assert.ok(basis.label.length > 0);
    assert.ok(basis.definition.length > 0);
    assert.ok(basis.fieldPath.includes("quote.USD") || basis.fieldPath.includes("minted_market_cap") || basis.fieldPath.includes("self_reported"));
  }
});

test("the same input always produces the same output", () => {
  const again = audit(raw);
  assert.equal(JSON.stringify(again.summary), JSON.stringify(summary));
  assert.equal(JSON.stringify(again.rows), JSON.stringify(result.rows));
});

test("positions break ties deterministically", () => {
  const values = [10, 10, 5];
  const keys = [
    { rank: 3, id: 30 },
    { rank: 2, id: 20 },
    { rank: 1, id: 10 },
  ];
  assert.deepEqual(assignPositions(values, keys), [2, 1, 3]);
});

test("rank distance helpers agree with hand computed values", () => {
  assert.deepEqual(midranks([30, 10, 20]), [1, 3, 2]);
  assert.deepEqual(midranks([10, 10, 20]), [2.5, 2.5, 1]);
  const footrule = spearmanFootrule([3, 2, 1], [1, 2, 3]);
  assert.equal(footrule.raw, 4);
  const kendall = kendallTauB([3, 2, 1], [1, 2, 3]);
  assert.equal(kendall.concordant, 0);
  assert.equal(kendall.discordant, 3);
  assert.equal(kendall.tauB, -1);
});

test("the tie corrected denominator matches a hand computed tie case", () => {
  // Ranks: left [4, 2.5, 2.5, 1], right [4, 3, 2, 1].
  // 5 concordant, 0 discordant, 1 pair tied on the left, 6 pairs in total.
  // tau-b = 5 / sqrt((6 - 1) x 6) = 0.912871
  const kendall = kendallTauB([1, 2, 2, 3], [1, 2, 3, 4]);
  assert.equal(kendall.concordant, 5);
  assert.equal(kendall.discordant, 0);
  assert.equal(kendall.tiePairsLeft, 1);
  assert.equal(kendall.tiePairsRight, 0);
  assert.equal(kendall.pairs, 6);
  assert.ok(Math.abs(kendall.tauB - 0.912871) < 1e-6);
});

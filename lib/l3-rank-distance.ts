/**
 * Layer 3: how far the whole market moves between two bases.
 *
 * Two standard rank distances are reported so "the market moved" becomes one
 * number. Both are computed on midranks, because equal caps are common at this
 * depth and an uncorrected distance would report movement that is not there.
 */

/**
 * Replaces values with their average rank, ties sharing the average.
 * @param values Values to rank, higher is better.
 * @returns Midrank per input position, 1 based.
 */
export function midranks(values: number[]): number[] {
  const order = values
    .map((value, index) => ({ value, index }))
    .sort((a, b) => (b.value - a.value) || (a.index - b.index));
  const ranks = new Array<number>(values.length);
  let start = 0;
  while (start < order.length) {
    let end = start;
    while (
      end + 1 < order.length &&
      order[end + 1].value === order[start].value
    ) {
      end += 1;
    }
    const average = (start + 1 + (end + 1)) / 2;
    for (let cursor = start; cursor <= end; cursor += 1) {
      ranks[order[cursor].index] = average;
    }
    start = end + 1;
  }
  return ranks;
}

/** Result of the Spearman footrule distance. */
export interface FootruleResult {
  raw: number;
  maximum: number;
  normalized: number;
}

/**
 * L1 distance between two orderings, on midranks, normalised by its maximum.
 * @param left Values under the first basis.
 * @param right Values under the second basis.
 * @returns Raw distance, the maximum possible for this size, and the ratio.
 */
export function spearmanFootrule(
  left: number[],
  right: number[]
): FootruleResult {
  const a = midranks(left);
  const b = midranks(right);
  let raw = 0;
  for (let index = 0; index < a.length; index += 1) {
    raw += Math.abs(a[index] - b[index]);
  }
  const size = a.length;
  const maximum = Math.floor((size * size) / 2);
  return { raw, maximum, normalized: maximum ? raw / maximum : 0 };
}

/** Result of the Kendall tau-b rank correlation. */
export interface KendallResult {
  tauB: number;
  concordant: number;
  discordant: number;
  tiePairsLeft: number;
  tiePairsRight: number;
  pairs: number;
}

/**
 * Kendall tau-b, using the tie corrected denominator.
 * @param left Values under the first basis.
 * @param right Values under the second basis.
 * @returns Tau-b plus the pair counts it was built from.
 */
export function kendallTauB(left: number[], right: number[]): KendallResult {
  const a = midranks(left);
  const b = midranks(right);
  const size = a.length;
  let concordant = 0;
  let discordant = 0;

  for (let i = 0; i < size; i += 1) {
    for (let j = i + 1; j < size; j += 1) {
      const deltaA = a[i] - a[j];
      const deltaB = b[i] - b[j];
      if (deltaA === 0 || deltaB === 0) continue;
      if (deltaA > 0 && deltaB > 0) concordant += 1;
      if (deltaA < 0 && deltaB < 0) concordant += 1;
      if (deltaA > 0 && deltaB < 0) discordant += 1;
      if (deltaA < 0 && deltaB > 0) discordant += 1;
    }
  }

  const countTiePairs = (ranks: number[]): number => {
    const groups = new Map<number, number>();
    for (const rank of ranks) {
      groups.set(rank, (groups.get(rank) ?? 0) + 1);
    }
    let total = 0;
    for (const groupSize of groups.values()) {
      total += (groupSize * (groupSize - 1)) / 2;
    }
    return total;
  };

  const pairs = (size * (size - 1)) / 2;
  const tiePairsLeft = countTiePairs(a);
  const tiePairsRight = countTiePairs(b);
  const denominator = Math.sqrt(
    (pairs - tiePairsLeft) * (pairs - tiePairsRight)
  );

  return {
    tauB: denominator ? (concordant - discordant) / denominator : 0,
    concordant,
    discordant,
    tiePairsLeft,
    tiePairsRight,
    pairs,
  };
}

/**
 * Coin metadata for the modal.
 *
 * This reads the keyed info endpoint rather than the anonymous one. The anonymous
 * endpoint answers with no key at all, but it carries its own allowance and
 * answers error 1022 (anonymous access limit) once that is spent, which in
 * practice is after a handful of coins from one address, so most of a table
 * opened quickly came back with no metadata at all. The keyed endpoint costs one
 * credit per call, is held in the server process for two hours, and answers
 * reliably.
 */

import {
  META_REFILL_MS,
  callerKey,
  giveBackMetaCall,
  takeMetaCall,
} from "@/lib/limits";
import { CMC_INFO } from "@/lib/links";
import { holdMetaCache, readMetaCache } from "@/lib/meta-cache";

interface CmcInfo {
  id: number;
  name: string;
  symbol: string;
  slug: string;
  logo: string;
  description?: string;
  category?: string;
  tags?: string[];
  date_added?: string;
  urls?: {
    website?: string[];
    twitter?: string[];
    reddit?: string[];
    technical_doc?: string[];
    source_code?: string[];
  };
}

/** Wall clock budget for one metadata call, covering the body read as well. */
const METADATA_TIMEOUT_MS = 8000;

/** Either the fields the modal reads, or the failure to answer with. */
type MetadataOutcome =
  | { ok: true; payload: Record<string, unknown> }
  | { ok: false; status: number; error: string };

/**
 * Reads one coin's metadata from upstream.
 * @param numeric Coin id, already checked as a positive whole number.
 * @param key Upstream key, already checked as present.
 * @returns The fields the modal needs, or the failure to report.
 */
async function readMetadata(numeric: number, key: string): Promise<MetadataOutcome> {
  // One budget for the whole exchange: this host answers in milliseconds, and a
  // stalled body must not hold the request open with no upper bound.
  const deadline = AbortSignal.timeout(METADATA_TIMEOUT_MS);

  try {
    const response = await fetch(`${CMC_INFO}?id=${numeric}`, {
      headers: { accept: "application/json", "X-CMC_PRO_API_KEY": key },
      signal: deadline,
    });

    if (!response.ok) {
      // An id the upstream registry no longer holds answers 400. That is a miss
      // for this coin rather than a fault, so it is reported as one.
      if (response.status === 400) {
        return { ok: false, status: 404, error: "no metadata for this id" };
      }
      console.error(
        `Metadata for coin ${numeric} was refused with status ${response.status}`
      );
      return { ok: false, status: 502, error: "metadata unavailable right now" };
    }

    const body = (await response.json()) as { data?: Record<string, CmcInfo> };
    const entry = body.data?.[String(numeric)];

    if (!entry) return { ok: false, status: 404, error: "no metadata for this id" };

    return {
      ok: true,
      payload: {
        id: entry.id,
        name: entry.name,
        symbol: entry.symbol,
        slug: entry.slug,
        logo: entry.logo,
        description: (entry.description ?? "").slice(0, 900),
        website: entry.urls?.website?.[0] ?? null,
        twitter: entry.urls?.twitter?.[0] ?? null,
        reddit: entry.urls?.reddit?.[0] ?? null,
        tags: (entry.tags ?? []).slice(0, 8),
        dateAdded: entry.date_added ?? null,
      },
    };
  } catch (error) {
    if (deadline.aborted) {
      return { ok: false, status: 504, error: "metadata request timed out" };
    }
    console.error(
      `The metadata call for coin ${numeric} failed: ${
        error instanceof Error ? `${error.name}: ${error.message}` : "unknown cause"
      }`
    );
    return { ok: false, status: 502, error: "metadata request failed" };
  }
}

/**
 * Coin metadata for one id, from a caller's own allowances.
 * @param request Incoming request, used to key the caller.
 * @param context Route context carrying the id parameter.
 * @returns The fields the modal reads, or a named failure.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const numeric = Number(id);

  if (!Number.isInteger(numeric) || numeric <= 0) {
    return Response.json({ error: "a numeric coin id is required" }, { status: 400 });
  }

  // A held answer costs no upstream credit, so it costs the caller nothing and is
  // served before any allowance is touched.
  const stored = readMetaCache(numeric);
  if (stored !== null) return Response.json(stored);

  // One bucket covers both concerns here: a call costs one credit and one slot,
  // so a caller that walks the id space is bounded by the same counter that bounds
  // what the walking costs.
  const caller = callerKey(request.headers);

  if (!takeMetaCall(caller)) {
    return Response.json(
      { error: "too many metadata calls from this address" },
      { status: 429, headers: { "retry-after": String(Math.ceil(META_REFILL_MS / 1000)) } }
    );
  }

  const key = process.env.CMC_API_KEY;

  if (key === undefined || key.length === 0) {
    giveBackMetaCall(caller);
    return Response.json({ error: "the metadata call is not configured" }, { status: 503 });
  }

  const outcome = await readMetadata(numeric, key);

  // A call that produced nothing spent nothing upstream, so it costs the caller
  // nothing either.
  if (!outcome.ok) {
    giveBackMetaCall(caller);
    return Response.json({ error: outcome.error }, { status: outcome.status });
  }

  holdMetaCache(numeric, outcome.payload);

  return Response.json(outcome.payload);
}
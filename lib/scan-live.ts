/**
 * One live scan of the listings endpoint, returned as a report or as a typed
 * failure.
 *
 * The request is time boxed, the payload is checked against the fields the audit
 * reads before anything is computed, and every failure keeps the upstream HTTP
 * status, the CMC error code and a remedy, so the interface can name what broke
 * instead of rendering an empty page.
 */

import { audit, type AuditResult } from "./audit.ts";
import type { CmcListingsResponse } from "./types.ts";

/** The endpoint this tool audits, exactly as the reference names it. */
export const SCAN_ENDPOINT =
  "https://pro-api.coinmarketcap.com/v1/cryptocurrency/listings/latest";

/** Rows requested when the caller asks for no size. */
export const DEFAULT_LIMIT = 500;

/** Largest page this route will forward, the endpoint's own ceiling. */
export const MAX_LIMIT = 5000;

/** Wall clock budget for one upstream call. The capture answered in 51 ms. */
export const SCAN_TIMEOUT_MS = 12_000;

/** How long a completed scan is held before the next request scans again. */
export const CACHE_TTL_MS = 120 * 60 * 1000;

/**
 * Completed scans, keyed by the page they were taken for. Held in the server
 * process, so a reload inside the window reuses the answer instead of spending
 * credits again. Each server instance keeps its own map.
 */
const held = new Map<string, { storedAt: number; report: LiveReport }>();

/**
 * Scans already on the wire, keyed the same way. Two sections of the page ask
 * for the same report at the same moment, and both should wait on one call.
 */
const inflight = new Map<string, Promise<ScanOutcome>>();

/**
 * Key for one page of the scan.
 * @param limit Rows requested.
 * @param start Offset of the first row.
 * @returns A key that separates one page from another.
 */
function cacheKey(limit: number, start: number): string {
  return `${limit}:${start}`;
}

/** Coins returned per credit, from the published credit rule. */
export const COINS_PER_CREDIT = 250;

/** Why a scan could not produce a report. */
export type ScanFailureKind =
  | "bad_request"
  | "missing_key"
  | "rejected_key"
  | "payment"
  | "forbidden"
  | "rate_limited"
  | "upstream"
  | "timeout"
  | "network"
  | "malformed";

/** A failure with enough detail for the interface and for the logs. */
export interface ScanFailure {
  kind: ScanFailureKind;
  status: number;
  code: number | null;
  title: string;
  detail: string;
  remedy: string;
}

/** Response level evidence kept beside the report. */
export interface ScanEvidence {
  endpoint: string;
  requestUrl: string;
  limit: number;
  start: number;
  capturedAt: string;
  credits: number;
  scanned: number;
  upstreamMs: number;
  apiMs: number;
  engineMs: number;
  /** True when the answer came from the hold instead of a call made for this request. */
  cached: boolean;
  /** How long the answer has been held. Zero on a fresh scan. */
  ageMs: number;
  /** The window a held answer stays valid for. */
  cacheTtlMs: number;
}

/** A completed scan, with the report and the evidence for it. */
export interface LiveReport {
  evidence: ScanEvidence;
  result: AuditResult;
}

/** Either a report, or the reason there is none. */
export type ScanOutcome =
  | { ok: true; report: LiveReport }
  | { ok: false; failure: ScanFailure };

/** The wording behind one upstream status, before the response is seen. */
interface FailureText {
  kind: ScanFailureKind;
  status: number;
  title: string;
  detail: string;
  remedy: string;
}

/**
 * CoinMarketCap error codes, from the published rate limits and troubleshooting
 * page. The table is the API's own, not an interpretation of it.
 */
const BY_CODE: Record<number, FailureText> = {
  1001: {
    kind: "rejected_key",
    status: 401,
    title: "The API key was rejected",
    detail: "CoinMarketCap answered 401 with API_KEY_INVALID for this key.",
    remedy: "Regenerate the key in the CMC developer portal and update CMC_API_KEY.",
  },
  1002: {
    kind: "missing_key",
    status: 401,
    title: "The request carried no API key",
    detail: "CoinMarketCap answered 401 with API_KEY_MISSING.",
    remedy: "Set CMC_API_KEY in the environment and scan again.",
  },
  1003: {
    kind: "payment",
    status: 402,
    title: "The plan needs activating",
    detail: "CoinMarketCap answered 402 with API_KEY_PLAN_REQUIRES_PAYEMENT.",
    remedy: "Activate the plan at pro.coinmarketcap.com/account/plan.",
  },
  1004: {
    kind: "payment",
    status: 402,
    title: "The plan has expired",
    detail: "CoinMarketCap answered 402 with API_KEY_PLAN_PAYMENT_EXPIRED.",
    remedy: "Renew the subscription in the CMC developer portal.",
  },
  1005: {
    kind: "forbidden",
    status: 403,
    title: "This endpoint needs a key",
    detail: "CoinMarketCap answered 403 with API_KEY_REQUIRED.",
    remedy: "Send the X-CMC_PRO_API_KEY header with the request.",
  },
  1006: {
    kind: "forbidden",
    status: 403,
    title: "The plan does not include this endpoint",
    detail: "CoinMarketCap answered 403 with API_KEY_PLAN_NOT_AUTHORIZED.",
    remedy: "Check the plan to endpoint map and upgrade if this call is needed.",
  },
  1007: {
    kind: "forbidden",
    status: 403,
    title: "The API key is disabled",
    detail: "CoinMarketCap answered 403 with API_KEY_DISABLED.",
    remedy: "Contact CMC support to have the key re enabled.",
  },
  1008: {
    kind: "rate_limited",
    status: 429,
    title: "The minute rate limit is spent",
    detail: "CoinMarketCap answered 429 with API_KEY_PLAN_MINUTE_RATE_LIMIT_REACHED.",
    remedy: "Wait 60 seconds for the limit to reset, then scan again.",
  },
  1009: {
    kind: "rate_limited",
    status: 429,
    title: "The daily rate limit is spent",
    detail: "CoinMarketCap answered 429 with API_KEY_PLAN_DAILY_RATE_LIMIT_REACHED.",
    remedy: "Wait for the daily reset, or upgrade the plan.",
  },
  1010: {
    kind: "rate_limited",
    status: 429,
    title: "The monthly credit limit is spent",
    detail: "CoinMarketCap answered 429 with API_KEY_PLAN_MONTHLY_RATE_LIMIT_REACHED.",
    remedy: "Wait for the monthly reset, or upgrade the plan.",
  },
  1011: {
    kind: "rate_limited",
    status: 429,
    title: "The IP rate limit is spent",
    detail: "CoinMarketCap answered 429 with IP_RATE_LIMIT_REACHED.",
    remedy: "Reduce concurrent requests from this address.",
  },
};

/** Wording for a status whose error code is absent or not in the table. */
const BY_STATUS: Record<number, FailureText> = {
  400: {
    kind: "bad_request",
    status: 400,
    title: "The request was refused",
    detail: "CoinMarketCap answered 400, which its reference maps to an invalid argument.",
    remedy: "Check the limit and start values against the endpoint reference.",
  },
  401: {
    kind: "rejected_key",
    status: 401,
    title: "The request was not authorised",
    detail: "CoinMarketCap answered 401 without a known error code.",
    remedy: "Verify the key in CMC_API_KEY is current.",
  },
  402: {
    kind: "payment",
    status: 402,
    title: "The plan needs attention",
    detail: "CoinMarketCap answered 402, which its reference maps to a billing problem.",
    remedy: "Review the balance in the CMC developer portal billing tab.",
  },
  403: {
    kind: "forbidden",
    status: 403,
    title: "The request was forbidden",
    detail: "CoinMarketCap answered 403, which its reference maps to a plan restriction.",
    remedy: "Check that the plan covers listings latest.",
  },
  429: {
    kind: "rate_limited",
    status: 429,
    title: "The rate limit is spent",
    detail: "CoinMarketCap answered 429 without a known error code.",
    remedy: "Wait for the limit to reset, then scan again.",
  },
  500: {
    kind: "upstream",
    status: 502,
    title: "CoinMarketCap returned a server error",
    detail: "CoinMarketCap answered 500, which its reference maps to an unexpected fault.",
    remedy: "Retry shortly, and check status.coinmarketcap.com.",
  },
};

/** Wording for anything the tables above do not cover. */
const UNKNOWN: FailureText = {
  kind: "upstream",
  status: 502,
  title: "The scan could not be completed",
  detail: "The upstream call did not return a usable response.",
  remedy: "Retry, and check status.coinmarketcap.com.",
};

/**
 * Credits the endpoint charges for a page of a given size.
 * @param limit Rows requested.
 * @returns Credits spent, at one credit per 250 rows rounded up.
 */
export function creditsFor(limit: number): number {
  return Math.ceil(limit / COINS_PER_CREDIT);
}

/**
 * Builds the failure for a response the API refused.
 * @param status HTTP status the upstream returned.
 * @param code Structured CMC error code, when the payload carried one.
 * @param message Upstream error message, when the payload carried one.
 * @returns The failure to answer with, quoting the upstream message verbatim.
 */
function refusal(status: number, code: number | null, message: string): ScanFailure {
  const text =
    (code !== null ? BY_CODE[code] : undefined) ?? BY_STATUS[status] ?? UNKNOWN;
  const quoted = message.length > 0 ? ` Upstream said: ${message}` : "";

  return {
    kind: text.kind,
    status: text.status,
    code,
    title: text.title,
    detail: `${text.detail}${quoted}`,
    remedy: text.remedy,
  };
}

/**
 * Confirms the payload carries every field the audit reads.
 * @param payload Parsed response body.
 * @returns The first missing or unusable field path, or null when the shape is usable.
 */
function firstMissingField(payload: unknown): string | null {
  if (payload === null || typeof payload !== "object") return "the response body";

  const body = payload as Partial<CmcListingsResponse>;

  if (body.status === undefined || body.status === null) return "status";
  if (typeof body.status.error_code !== "number") return "status.error_code";
  if (typeof body.status.timestamp !== "string") return "status.timestamp";
  if (!Array.isArray(body.data)) return "data";
  if (body.data.length === 0) return "data, which came back empty";

  const first = body.data[0] as unknown as Record<string, unknown>;
  for (const key of ["id", "cmc_rank", "circulating_supply"]) {
    if (typeof first[key] !== "number") return `data[0].${key}`;
  }
  if (typeof first.symbol !== "string") return "data[0].symbol";

  const quote = (first.quote as { USD?: Record<string, unknown> } | undefined)?.USD;
  if (quote === undefined) return "data[0].quote.USD";
  for (const key of ["price", "market_cap", "fully_diluted_market_cap"]) {
    if (typeof quote[key] !== "number") return `data[0].quote.USD.${key}`;
  }

  return null;
}

/**
 * Scans the listings endpoint once and audits the response, reusing a recent
 * answer while its window is still open.
 * @param limit Rows to request, clamped by the caller against MAX_LIMIT.
 * @param start Offset of the first row.
 * @param refresh When true, ignores the hold and scans again.
 * @returns The report with its evidence, or the reason no report could be made.
 */
export async function scanLive(
  limit: number = DEFAULT_LIMIT,
  start: number = 1,
  refresh: boolean = false
): Promise<ScanOutcome> {
  const slot = cacheKey(limit, start);
  const entry = held.get(slot);

  if (!refresh && entry !== undefined) {
    const ageMs = performance.now() - entry.storedAt;
    if (ageMs < CACHE_TTL_MS) {
      return {
        ok: true,
        report: {
          result: entry.report.result,
          evidence: { ...entry.report.evidence, cached: true, ageMs },
        },
      };
    }
    held.delete(slot);
  }

  const already = inflight.get(slot);
  if (!refresh && already !== undefined) return already;

  const run = scan(limit, start, slot);
  inflight.set(slot, run);
  try {
    return await run;
  } finally {
    inflight.delete(slot);
  }
}

/**
 * Performs one upstream call, audits it and files the answer in the hold.
 * @param limit Rows to request, clamped by the caller against MAX_LIMIT.
 * @param start Offset of the first row.
 * @param slot Hold key for this page.
 * @returns The report with its evidence, or the reason no report could be made.
 */
async function scan(
  limit: number,
  start: number,
  slot: string
): Promise<ScanOutcome> {
  const key = process.env.CMC_API_KEY;

  if (key === undefined || key.length === 0) {
    return {
      ok: false,
      failure: {
        kind: "missing_key",
        status: 500,
        code: null,
        title: "No API key is configured",
        detail:
          "CMC_API_KEY is missing from this environment, so the scan cannot be sent. The key is read on the server only and is never exposed to the browser.",
        remedy: "Add CMC_API_KEY to .env.local for local runs, or to the hosting environment.",
      },
    };
  }

  const requestUrl =
    `${SCAN_ENDPOINT}?start=${start}&limit=${limit}` +
    "&sort=market_cap&sort_dir=desc&cryptocurrency_type=all";

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SCAN_TIMEOUT_MS);
  const apiStarted = performance.now();

  let response: Response;
  try {
    // Fresh on every request, so the capture timestamp can never freeze.
    response = await fetch(requestUrl, {
      headers: { "X-CMC_PRO_API_KEY": key, accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });
  } catch (error) {
    clearTimeout(timer);
    const timedOut = controller.signal.aborted;
    return {
      ok: false,
      failure: timedOut
        ? {
            kind: "timeout",
            status: 504,
            code: null,
            title: "The upstream call timed out",
            detail: `CoinMarketCap did not answer within ${SCAN_TIMEOUT_MS} milliseconds, so the request was aborted.`,
            remedy: "Retry, and check status.coinmarketcap.com if it repeats.",
          }
        : {
            kind: "network",
            status: 502,
            code: null,
            title: "The upstream call could not be made",
            detail: `The request to the listings endpoint failed before a response arrived: ${
              error instanceof Error ? error.message : "unknown cause"
            }`,
            remedy: "Check network access from the server and retry.",
          },
    };
  }

  clearTimeout(timer);
  const apiMs = Math.round(performance.now() - apiStarted);

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const envelope = payload as
      | { status?: { error_code?: number; error_message?: string | null } }
      | null;
    const code = envelope?.status?.error_code ?? null;
    const message = envelope?.status?.error_message ?? "";
    return { ok: false, failure: refusal(response.status, code, message) };
  }

  const missing = firstMissingField(payload);
  if (missing !== null) {
    return {
      ok: false,
      failure: {
        kind: "malformed",
        status: 502,
        code: null,
        title: "The response was not in the documented shape",
        detail: `The scan answered ${response.status} but the payload is missing ${missing}, so no number can be trusted from it.`,
        remedy: "Re-read the listings latest reference and check for a response format change.",
      },
    };
  }

  const engineStarted = performance.now();
  const result = audit(payload as CmcListingsResponse);
  const engineMs = Math.round(performance.now() - engineStarted);

  const report: LiveReport = {
    result,
    evidence: {
      endpoint: SCAN_ENDPOINT,
      requestUrl,
      limit,
      start,
      capturedAt: result.meta.timestamp,
      credits: result.meta.creditCount,
      scanned: result.meta.scanned,
      upstreamMs: result.meta.elapsedMs,
      apiMs,
      engineMs,
      cached: false,
      ageMs: 0,
      cacheTtlMs: CACHE_TTL_MS,
    },
  };

  held.set(slot, { storedAt: performance.now(), report });

  return { ok: true, report };
}

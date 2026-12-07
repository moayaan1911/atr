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
import {
  CLIENT_CREDIT_CAPACITY,
  CLIENT_REFILL_MS,
  MAX_CONCURRENT_SCANS,
  UNIDENTIFIED_CALLER,
  creditsLeft,
  giveBackCredits,
  takeCredits,
  takeScanSlot,
} from "./limits.ts";
import { CMC_LISTINGS } from "./links.ts";
import type { CmcListingsResponse } from "./types.ts";

/** The endpoint this tool audits, exactly as the reference names it. */
export const SCAN_ENDPOINT = CMC_LISTINGS;

/** Rows requested when the caller asks for no size. */
export const DEFAULT_LIMIT = 500;

/** Largest page this route will forward, the endpoint's own ceiling. */
export const MAX_LIMIT = 5000;

/** Deepest offset the route forwards. This tool audits the top of the market. */
export const MAX_START = 10_000;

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

/** Largest number of pages the hold keeps. Past this, the oldest answer goes. */
export const MAX_HELD = 32;

/**
 * Freezes a value and everything under it.
 *
 * A held report is handed to every caller by reference, so freezing it is what
 * stops one reader from changing what the next reader sees. The engine builds and
 * mutates its rows before this point, and the hold only ever carries finished
 * reports, so nothing legitimate needs to write here afterwards.
 * @param value Value to freeze in place.
 * @returns The same value, frozen.
 */
function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== "object") return value;
  for (const entry of Object.values(value as Record<string, unknown>)) deepFreeze(entry);
  return Object.freeze(value);
}

/**
 * Trims the hold before anything is written to it: expired answers go first,
 * then the oldest ones, so the map can never outgrow the cap however many
 * distinct pages a caller asks for.
 * @param now Monotonic clock reading, the same clock the writes are timed with.
 */
function trimHeld(now: number): void {
  for (const [key, entry] of held) {
    if (now - entry.storedAt >= CACHE_TTL_MS) held.delete(key);
  }
  while (held.size > MAX_HELD) {
    const oldest = held.keys().next();
    if (oldest.done === true) break;
    held.delete(oldest.value);
  }
}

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
  | "busy"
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
 * @returns The failure to answer with.
 */
function refusal(status: number, code: number | null, message: string): ScanFailure {
  const text =
    (code !== null ? BY_CODE[code] : undefined) ?? BY_STATUS[status] ?? UNKNOWN;

  // The upstream message stays out of the answer on purpose: it is written for
  // whoever holds the key, so echoing it back describes the upstream account to
  // a stranger. The detail goes to the log, and the code and status are still
  // reported because the upstream reference publishes both.
  if (message.length > 0) {
    console.error(
      `CoinMarketCap refused the scan with status ${status} and code ${code ?? "none"}: ${message}`
    );
  }

  return {
    kind: text.kind,
    status: text.status,
    code,
    title: text.title,
    detail: text.detail,
    remedy: text.remedy,
  };
}

/**
 * The failure for a call the deadline cut off. Shared by the request and the
 * body read, because one budget covers the whole exchange.
 * @returns The timeout failure.
 */
function deadlineFailure(): ScanFailure {
  return {
    kind: "timeout",
    status: 504,
    code: null,
    title: "The upstream call timed out",
    detail: `CoinMarketCap did not answer within ${SCAN_TIMEOUT_MS} milliseconds, so the request was aborted.`,
    remedy: "Retry, and check status.coinmarketcap.com if it repeats.",
  };
}

/**
 * The failure for a request that never produced a response.
 *
 * The raw reason goes to the log rather than the answer, because a fetch error
 * can carry internal host and resolver detail that is no use to a caller and
 * some use to an attacker.
 * @param error Whatever the fetch threw.
 * @returns The failure to answer with.
 */
function networkFailure(error: unknown): ScanFailure {
  const reason = error instanceof Error ? `${error.name}: ${error.message}` : "unknown cause";

  // A prerender closes its own fetch once the shell is done, and that arrives here
  // as an abort. Nothing failed and nothing was spent, so it does not get an error
  // line in a build log that a reader would reasonably read as a broken build.
  if (!reason.toLowerCase().includes("prerender")) {
    console.error(`The scan could not be sent: ${reason}`);
  }

  return {
    kind: "network",
    status: 502,
    code: null,
    title: "The upstream call could not be made",
    detail: "The request to the listings endpoint failed before a response arrived.",
    remedy: "Check network access from the server and retry.",
  };
}

/**
 * Confirms the payload carries every field the audit reads.
 *
 * Every row is checked, not just the first, because the engine walks the whole
 * array: one malformed row deep inside a page of thousands would otherwise reach
 * the arithmetic unchecked. A field the engine has a documented fallback for,
 * such as the fully diluted cap, only has to be the right type when it is there,
 * and a null is left alone, because the supply fields really are null for a large
 * share of the market.
 * @param payload Parsed response body.
 * @returns The first unusable field path, or null when the whole shape is usable.
 */
function firstUnusableField(payload: unknown): string | null {
  if (payload === null || typeof payload !== "object") return "the response body";

  const body = payload as Partial<CmcListingsResponse>;

  if (body.status === undefined || body.status === null) return "status";
  if (typeof body.status.error_code !== "number") return "status.error_code";
  if (typeof body.status.timestamp !== "string") return "status.timestamp";
  if (!Array.isArray(body.data)) return "data";
  if (body.data.length === 0) return "data, which came back empty";

  for (let index = 0; index < body.data.length; index += 1) {
    const row = body.data[index] as unknown as Record<string, unknown> | null;

    if (row === null || typeof row !== "object") return `data[${index}]`;

    for (const key of ["id", "cmc_rank", "circulating_supply"]) {
      if (typeof row[key] !== "number") return `data[${index}].${key}`;
    }
    if (typeof row.symbol !== "string") return `data[${index}].symbol`;

    const quote = (row.quote as { USD?: Record<string, unknown> } | undefined)?.USD;
    if (quote === undefined || quote === null) return `data[${index}].quote.USD`;

    for (const key of ["price", "market_cap"]) {
      if (typeof quote[key] !== "number") return `data[${index}].quote.USD.${key}`;
    }

    const diluted = quote.fully_diluted_market_cap;
    if (diluted !== null && diluted !== undefined && typeof diluted !== "number") {
      return `data[${index}].quote.USD.fully_diluted_market_cap`;
    }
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
  refresh: boolean = false,
  caller: string = UNIDENTIFIED_CALLER
): Promise<ScanOutcome> {
  const slot = cacheKey(limit, start);
  const entry = held.get(slot);
  const now = performance.now();

  if (!refresh && entry !== undefined) {
    const ageMs = now - entry.storedAt;
    if (ageMs < CACHE_TTL_MS) {
      // A hit is also a use, so the answer moves back to the newest end.
      held.delete(slot);
      held.set(slot, entry);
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

  // One scan per page at a time, whatever the caller asked for: a scan already
  // on the wire is by definition new, so a refresh joins it rather than sending
  // a second paid call, and the slot can never be overwritten mid flight.
  const already = inflight.get(slot);
  if (already !== undefined) return already;

  const run = scan(limit, start, slot, caller);
  inflight.set(slot, run);
  try {
    return await run;
  } finally {
    // Only the scan that owns the slot clears it.
    if (inflight.get(slot) === run) inflight.delete(slot);
  }
}

/**
 * Scans one page under the two ceilings: the caller has to hold the credits the
 * call will spend, and one of the scan slots has to be free.
 *
 * The charge happens here rather than at the route so an answer served from the
 * hold costs nothing, and it is handed back when no report was produced, because
 * a failed call does not spend upstream credits.
 * @param limit Rows to request, clamped by the caller against MAX_LIMIT.
 * @param start Offset of the first row.
 * @param slot Hold key for this page.
 * @param caller Key of the caller the credits are charged to.
 * @returns The report with its evidence, or the reason no report could be made.
 */
async function scan(
  limit: number,
  start: number,
  slot: string,
  caller: string
): Promise<ScanOutcome> {
  const key = process.env.CMC_API_KEY;

  if (key === undefined || key.length === 0) {
    return {
      ok: false,
      failure: {
        kind: "missing_key",
        status: 503,
        code: null,
        title: "The scan is not configured",
        detail: "This deployment has no upstream key set, so no scan can be sent.",
        remedy: "Set the key in the environment and scan again.",
      },
    };
  }

  const cost = creditsFor(limit);

  if (!takeCredits(caller, cost)) {
    return {
      ok: false,
      failure: {
        kind: "rate_limited",
        status: 429,
        code: null,
        title: "This caller has spent its credits",
        detail:
          `Each caller may hold ${CLIENT_CREDIT_CAPACITY} credits at once and wins one back every ` +
          `${Math.round(CLIENT_REFILL_MS / 1000)} seconds. This page costs ${cost} and ` +
          `${creditsLeft(caller)} are left.`,
        remedy: "Wait for the bucket to refill, or ask for a smaller page.",
      },
    };
  }

  const release = takeScanSlot();

  if (release === null) {
    return {
      ok: false,
      failure: {
        kind: "busy",
        status: 503,
        code: null,
        title: "Every scan slot is in use",
        detail: `This instance runs at most ${MAX_CONCURRENT_SCANS} scans at once and all of them are on the wire.`,
        remedy: "Retry in a moment.",
      },
    };
  }

  try {
    const outcome = await scanPage(limit, start, slot, key);
    if (!outcome.ok) giveBackCredits(caller, cost);
    return outcome;
  } finally {
    release();
  }
}

/**
 * Performs one upstream call, audits it and files the answer in the hold.
 * @param limit Rows to request, clamped by the caller against MAX_LIMIT.
 * @param start Offset of the first row.
 * @param slot Hold key for this page.
 * @param key Upstream key, already confirmed present.
 * @returns The report with its evidence, or the reason no report could be made.
 */
async function scanPage(
  limit: number,
  start: number,
  slot: string,
  key: string
): Promise<ScanOutcome> {
  const requestUrl =
    `${SCAN_ENDPOINT}?start=${start}&limit=${limit}` +
    "&sort=market_cap&sort_dir=desc&cryptocurrency_type=all";

  // One budget for the whole exchange. It stays armed through the body read, so
  // a response whose headers arrive quickly and whose body then stalls is still
  // cut off instead of holding the request open with no upper bound.
  const deadline = AbortSignal.timeout(SCAN_TIMEOUT_MS);
  const apiStarted = performance.now();

  let response: Response;
  try {
    // Fresh on every request, so the capture timestamp can never freeze.
    response = await fetch(requestUrl, {
      headers: { "X-CMC_PRO_API_KEY": key, accept: "application/json" },
      cache: "no-store",
      signal: deadline,
    });
  } catch (error) {
    return {
      ok: false,
      failure: deadline.aborted ? deadlineFailure() : networkFailure(error),
    };
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // A body cut off by the deadline lands here too, so the budget is checked again.
    if (deadline.aborted) return { ok: false, failure: deadlineFailure() };
    payload = null;
  }

  const apiMs = Math.round(performance.now() - apiStarted);

  if (!response.ok) {
    const envelope = payload as
      | { status?: { error_code?: number; error_message?: string | null } }
      | null;
    const code = envelope?.status?.error_code ?? null;
    const message = envelope?.status?.error_message ?? "";
    return { ok: false, failure: refusal(response.status, code, message) };
  }

  const missing = firstUnusableField(payload);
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
  let result: AuditResult;
  try {
    result = audit(payload as CmcListingsResponse);
  } catch (error) {
    // The shape check passed, so this is a fault this code did not anticipate.
    // It is reported as a failure rather than thrown, and the reason is logged.
    console.error(
      `The audit threw on a payload that passed the shape check: ${
        error instanceof Error ? `${error.name}: ${error.message}` : "unknown cause"
      }`
    );
    return {
      ok: false,
      failure: {
        kind: "malformed",
        status: 502,
        code: null,
        title: "The response could not be audited",
        detail: "The payload carried the fields the scan checks, but the audit could not be completed on it.",
        remedy: "Retry, and check status.coinmarketcap.com if it repeats.",
      },
    };
  }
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

  // Written first, then trimmed, so the map is at or under the cap once the
  // call returns rather than one entry over it.
  const storedAt = performance.now();
  held.set(slot, { storedAt, report: deepFreeze(report) });
  trimHeld(storedAt);

  return { ok: true, report };
}

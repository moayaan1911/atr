/**
 * The live scan, served over HTTP.
 *
 * The key stays on the server, a completed scan is held in the process for
 * CACHE_TTL_MS so reloads do not keep spending credits, and a refusal answers
 * with the upstream status, the CMC error code and a readable reason instead of
 * an empty body.
 */

import { callerKey } from "@/lib/limits";
import {
  creditsFor,
  DEFAULT_LIMIT,
  MAX_LIMIT,
  MAX_START,
  scanLive,
  type ScanFailure,
} from "@/lib/scan-live";

/** Headers that keep every answer fresh, on success and on failure alike. */
const FRESH = { "cache-control": "no-store" } as const;

/** Longest parameter this route will read, so a huge value is refused on sight. */
const MAX_DIGITS = 9;

/**
 * Reads a query parameter that must be a plain decimal whole number.
 *
 * Only digits are accepted, so spellings such as `0x10`, `+5`, `1e21` and a
 * padded value are refused rather than quietly coerced, the length is capped
 * before any conversion, and the value is bounded above so it cannot reach the
 * upstream query unbounded.
 * @param value Raw parameter value, or null when it was not sent.
 * @param fallback Value used when the parameter is absent or empty.
 * @param ceiling Largest value this parameter is allowed to carry.
 * @returns The parsed value, or null when it was sent but is unusable.
 */
function readWholeNumber(
  value: string | null,
  fallback: number,
  ceiling: number
): number | null {
  if (value === null) return fallback;
  const text = value.trim();
  if (text.length === 0) return fallback;
  if (text.length > MAX_DIGITS || !/^[0-9]+$/.test(text)) return null;
  const parsed = Number(text);
  if (parsed < 1 || parsed > ceiling) return null;
  return parsed;
}

/**
 * Reads a boolean flag from a query parameter.
 * @param value Raw parameter value, or null when it was not sent.
 * @returns True when the parameter is present and not an explicit false.
 */
function readFlag(value: string | null): boolean {
  if (value === null) return false;
  const normalised = value.trim().toLowerCase();
  return normalised.length > 0 && normalised !== "0" && normalised !== "false";
}

/**
 * True when a request carries an Origin that is not this host.
 *
 * The reference guidance is to compare a present Origin against the target
 * origin, and to treat an opaque `null` origin as untrusted. The whole origin is
 * compared, scheme and port included, so an `http` page against an `https` target
 * and a sibling port do not pass. A request with no Origin at all is a caller
 * rather than a page, and is let through: there is no session to ride here and
 * the credit bucket is what bounds the spend.
 * @param request Incoming request.
 * @returns True when another site started this request.
 */
function fromAnotherSite(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (origin === null) return false;
  if (origin === "null") return true;
  try {
    return new URL(origin).origin !== new URL(request.url).origin;
  } catch {
    return true;
  }
}

/**
 * Answers with a failure body and the status it belongs to.
 * @param failure Failure to serialise.
 * @returns A JSON response carrying the failure.
 */
function refuse(failure: ScanFailure): Response {
  return Response.json({ ok: false, failure }, { status: failure.status, headers: FRESH });
}

/**
 * Scans the top of the market and returns the audit as JSON.
 * @param request Incoming request. Accepts limit, start and refresh as query parameters.
 * @returns The report with its evidence, or the reason it could not be produced.
 */
export async function GET(request: Request) {
  if (fromAnotherSite(request)) {
    return refuse({
      kind: "forbidden",
      status: 403,
      code: null,
      title: "This route does not run for another site",
      detail:
        "A scan spends credits, so a page must not be able to start one on a reader's behalf. Call the route directly instead.",
      remedy: "Call it from a script, a server or the address bar, not from another site's page.",
    });
  }

  const url = new URL(request.url);
  const limit = readWholeNumber(url.searchParams.get("limit"), DEFAULT_LIMIT, MAX_LIMIT);
  const start = readWholeNumber(url.searchParams.get("start"), 1, MAX_START);

  if (limit === null || start === null) {
    return refuse({
      kind: "bad_request",
      status: 400,
      code: null,
      title: "The query could not be read",
      detail:
        "limit and start must be plain whole numbers when they are sent. " +
        `limit accepts 1 to ${MAX_LIMIT} rows, and start accepts 1 to ${MAX_START}.`,
      remedy: `Call the route as /api/audit?limit=${DEFAULT_LIMIT}&start=1`,
    });
  }

  const refresh = readFlag(url.searchParams.get("refresh"));
  const outcome = await scanLive(limit, start, refresh, callerKey(request.headers));

  if (!outcome.ok) return refuse(outcome.failure);

  return Response.json(
    {
      ok: true,
      evidence: {
        ...outcome.report.evidence,
        creditsForThisPage: creditsFor(limit),
      },
      report: outcome.report.result,
    },
    { status: 200, headers: FRESH }
  );
}
